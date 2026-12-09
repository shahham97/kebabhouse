// usage: node capture.js stills   |   node capture.js render [posterSec]
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('d:/kababshop/aus_kebab/node_modules/@playwright/test');

const FPS = 30;
const N_FRAMES = 1878;
const DEFAULT_POSTER_T = 8.20;
const CONCURRENCY = 3;

const STILL_TIMES = [2.80, 4.16, 8.20, 15.20, 19.20, 27.50, 35.00, 37.65, 43.20, 51.00, 56.80, 61.70];

(async () => {
  const [mode, arg] = process.argv.slice(2);
  const browser = await chromium.launch();
  const url = 'file:///' + path.resolve(__dirname, 'site/index.html').replace(/\\/g, '/');

  if (mode === 'stills') {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on('console', m => console.log('[page]', m.text()));
    page.on('pageerror', e => console.log('[err]', e.message));
    await page.goto(url);
    await page.evaluate(() => window.__ready);
    const outDir = path.join(__dirname, 'stills');
    fs.mkdirSync(outDir, { recursive: true });
    for (const t of STILL_TIMES) {
      await page.evaluate(t => render(t, Math.round(t * 30), false), t);
      const outPath = path.join(outDir, `t${t.toFixed(2)}.jpg`);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 88 });
      console.log('still', outPath);
    }
    await page.close();
  } else if (mode === 'render') {
    const posterT = arg ? Number(arg) : DEFAULT_POSTER_T;
    const posterPath = path.resolve(__dirname, '..', 'brag.jpg');
    const videoPath = path.join(__dirname, 'video_only.mp4');

    const pages = await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        const pg = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
        pg.on('pageerror', e => console.log('[err]', e.message));
        await pg.goto(url);
        await pg.evaluate(() => window.__ready);
        return pg;
      })
    );

    // Capture crisp settled poster frame (isPoster = true ensures zero flash/fade)
    await pages[0].evaluate(t => render(t, Math.round(t * 30), true), posterT);
    await pages[0].screenshot({ path: posterPath, type: 'jpeg', quality: 92 });
    console.log('poster', posterPath, 'at t=' + posterT);

    const ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-framerate', String(FPS),
        '-c:v', 'mjpeg',
        '-i', '-',
        '-c:v', 'libx264',
        '-preset', 'slow',
        '-crf', '15',
        '-pix_fmt', 'yuv420p',
        '-r', String(FPS),
        videoPath,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] }
    );

    // Render in batches of CONCURRENCY, writing strictly in frame order 0..N_FRAMES-1
    for (let base = 0; base < N_FRAMES; base += CONCURRENCY) {
      const count = Math.min(CONCURRENCY, N_FRAMES - base);
      const bufs = await Promise.all(
        Array.from({ length: count }, async (_, k) => {
          const f = base + k;
          const pg = pages[k];
          if (f === 0) {
            await pg.evaluate(t => render(t, Math.round(t * 30), true), posterT);
          } else {
            await pg.evaluate(([t, fr]) => render(t, fr, false), [f / FPS, f]);
          }
          return pg.screenshot({ type: 'jpeg', quality: 98 });
        })
      );
      for (const buf of bufs) {
        if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      }
      if (base % 150 === 0 || base + count >= N_FRAMES) {
        console.log('frame', base + count, '/', N_FRAMES);
      }
    }

    ff.stdin.end();
    const code = await new Promise(r => ff.on('close', r));
    if (code !== 0) process.exitCode = code;
    await Promise.all(pages.map(pg => pg.close()));
  } else {
    console.error('Unknown mode:', mode);
    process.exitCode = 1;
  }

  await browser.close();
})();
