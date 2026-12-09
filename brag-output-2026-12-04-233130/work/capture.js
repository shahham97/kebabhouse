// usage: node capture.js stills   |   node capture.js render [posterSec]
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('d:/kababshop/aus_kebab/node_modules/@playwright/test');

const FPS = 30;
const DUR = 21.30;
const N_FRAMES = 639;
const DEFAULT_POSTER_T = 7.35;

const STILL_TIMES = [2.95, 4.16, 4.25, 7.35, 8.33, 11.75, 12.50, 14.85, 15.63, 17.85, 18.76, 20.20];

(async () => {
  const [mode, arg] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[err]', e.message));
  await page.goto('file:///' + path.resolve(__dirname, 'site/index.html').replace(/\\/g, '/'));
  await page.evaluate(() => window.__ready);

  if (mode === 'stills') {
    const outDir = path.join(__dirname, 'stills');
    fs.mkdirSync(outDir, { recursive: true });
    for (const t of STILL_TIMES) {
      await page.evaluate(t => render(t, Math.round(t * 30), false), t);
      const outPath = path.join(outDir, `t${t.toFixed(2)}.jpg`);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 88 });
      console.log('still', outPath);
    }
  } else if (mode === 'render') {
    const posterT = arg ? Number(arg) : DEFAULT_POSTER_T;
    const posterPath = path.resolve(__dirname, '..', 'brag.jpg');
    const videoPath = path.join(__dirname, 'video_only.mp4');

    // Capture crisp settled poster frame (isPoster = true ensures zero flash/fade)
    await page.evaluate(t => render(t, Math.round(t * 30), true), posterT);
    await page.screenshot({ path: posterPath, type: 'jpeg', quality: 92 });
    console.log('poster', posterPath, 'at t=' + posterT);

    const ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-framerate', String(FPS),
        '-c:v', 'png',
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

    for (let f = 0; f < N_FRAMES; f++) {
      if (f === 0) {
        // Bake settled poster as frame 0 without altering duration or audio sync
        await page.evaluate(t => render(t, Math.round(t * 30), true), posterT);
      } else {
        await page.evaluate(([t, fr]) => render(t, fr, false), [f / FPS, f]);
      }
      const buf = await page.screenshot({ type: 'png' });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 60 === 0 || f === N_FRAMES - 1) console.log('frame', f, '/', N_FRAMES);
    }
    ff.stdin.end();
    const code = await new Promise(r => ff.on('close', r));
    if (code !== 0) process.exitCode = code;
  } else {
    console.error('Unknown mode:', mode);
    process.exitCode = 1;
  }

  await browser.close();
})();
