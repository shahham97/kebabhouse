import json
from pathlib import Path
import librosa
import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
FPS = 30
DUR = 62.60
N_FRAMES = 1878  # round(62.60 * 30)
N_SAMPLES = int(round(DUR * SR))  # 3,004,800

BEAT = 60.0 / 115.0
T0 = 0.028
BAR_LEN = 4.0 * BEAT

PART_A_START = T0 + 22.0 * BAR_LEN  # 45.941043s
SPLICE_TIME = 4.0 * BAR_LEN  # 8.347826s (4 bars: Bars 22-25)
PART_B_NOMINAL = T0 + 30.0 * BAR_LEN  # 62.636696s (Bars 30-55 + natural tail)

SFX_ROOT = Path(r"C:\Users\Shaham\.gemini\config\skills\brag\assets\sfx")
WORK_DIR = Path(__file__).resolve().parent


def ensure_stereo(y: np.ndarray) -> np.ndarray:
    if y.ndim == 1:
        return np.stack([y, y], axis=1)
    if y.shape[0] == 2 and y.shape[1] != 2:
        return y.T
    if y.shape[1] == 1:
        return np.repeat(y, 2, axis=1)
    return y[:, :2]


def load_sfx(rel_path: str, gain: float) -> np.ndarray:
    data, file_sr = sf.read(SFX_ROOT / rel_path, dtype="float32", always_2d=True)
    if file_sr != SR:
        resampled = [
            librosa.resample(data[:, ch], orig_sr=file_sr, target_sr=SR)
            for ch in range(data.shape[1])
        ]
        data = np.stack(resampled, axis=1)
    data = ensure_stereo(data)

    # Warm 6.5 kHz 1st-order Butterworth lowpass
    b, a = signal.butter(1, 6500.0 / (0.5 * SR), btype="low")
    filtered = signal.lfilter(b, a, data, axis=0)

    # Subtle 35ms -18dB stereo room tap
    delay_samples = int(round(0.035 * SR))
    tap_gain = 10 ** (-18.0 / 20.0)
    out = np.zeros((filtered.shape[0] + delay_samples, 2), dtype=np.float32)
    out[: filtered.shape[0]] += filtered
    out[delay_samples:, 0] += filtered[:, 1] * tap_gain
    out[delay_samples:, 1] += filtered[:, 0] * tap_gain
    return out * gain


def main() -> None:
    y_raw, _ = librosa.load(WORK_DIR / "track.mp3", sr=SR, mono=False)
    track = ensure_stereo(y_raw.astype(np.float32))

    idx_a0 = int(round(PART_A_START * SR))
    splice_idx = int(round(SPLICE_TIME * SR))
    xfade_len = int(round(0.025 * SR))  # 25 ms

    idx_a_end = idx_a0 + splice_idx
    match_win = int(round(0.250 * SR))
    search_rad = int(round(0.025 * SR))

    ref = track[idx_a_end : idx_a_end + match_win].mean(axis=1)
    ref_norm = np.linalg.norm(ref) + 1e-12

    idx_b_nom = int(round(PART_B_NOMINAL * SR))
    best_offset = 0
    best_corr = -1.0
    for off in range(-search_rad, search_rad + 1):
        cand = track[idx_b_nom + off : idx_b_nom + off + match_win].mean(axis=1)
        corr = float(np.dot(ref, cand) / (ref_norm * (np.linalg.norm(cand) + 1e-12)))
        if corr > best_corr:
            best_corr = corr
            best_offset = off

    idx_b0 = idx_b_nom + best_offset

    half_x = xfade_len // 2
    part_a = track[idx_a0 : idx_a_end + (xfade_len - half_x)].copy()
    need_b = N_SAMPLES - (splice_idx - half_x)
    part_b = track[idx_b0 - half_x : idx_b0 - half_x + need_b].copy()
    if part_b.shape[0] < need_b:
        pad = np.zeros((need_b - part_b.shape[0], 2), dtype=np.float32)
        part_b = np.vstack([part_b, pad])

    fade_curve = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, xfade_len, dtype=np.float32))
    fade_out = (1.0 - fade_curve)[:, None]
    fade_in = fade_curve[:, None]

    music = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    x_start = splice_idx - half_x
    x_end = x_start + xfade_len

    music[:x_start] = part_a[:x_start]
    music[x_start:x_end] = (
        part_a[x_start : x_start + xfade_len] * fade_out
        + part_b[:xfade_len] * fade_in
    )
    music[x_end:] = part_b[xfade_len : xfade_len + (N_SAMPLES - x_end)]

    # 0.18s fade-in, 0.30s safety tail fade (62.30s -> 62.60s)
    fin_len = int(round(0.18 * SR))
    fout_len = int(round(0.30 * SR))
    music[:fin_len] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fin_len, dtype=np.float32)))[:, None]
    music[-fout_len:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fout_len, dtype=np.float32)))[:, None]

    m_peak = float(np.max(np.abs(music))) + 1e-12
    music *= 0.78 / m_peak

    # Extract 1,878-frame (30 fps) bass and rms arrays
    mono_m = music.mean(axis=1)
    hop = SR // FPS  # 1600 samples/frame
    stft = np.abs(librosa.stft(mono_m, n_fft=4096, hop_length=hop, center=True))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=4096)
    bass_mask = (freqs >= 35.0) & (freqs <= 140.0)
    bass_raw = stft[bass_mask].mean(axis=0)[:N_FRAMES]
    rms_raw = librosa.feature.rms(y=mono_m, frame_length=2048, hop_length=hop, center=True)[0][:N_FRAMES]

    def norm_smooth(arr: np.ndarray) -> list[float]:
        sm = np.empty_like(arr)
        val = float(arr[0])
        for i, x in enumerate(arr):
            val = 0.35 * val + 0.65 * float(x)
            sm[i] = val
        hi = float(np.percentile(sm, 98)) or 1.0
        return [round(float(np.clip(v / hi, 0.0, 1.0)), 4) for v in sm]

    energy = {
        "fps": FPS,
        "frames": N_FRAMES,
        "bass": norm_smooth(bass_raw),
        "rms": norm_smooth(rms_raw),
    }
    energy_json = json.dumps(energy)
    (WORK_DIR / "energy.json").write_text(energy_json, encoding="utf-8")
    (WORK_DIR / "site" / "energy.js").write_text(f"window.ENERGY = {energy_json};\n", encoding="utf-8")

    sfx_events = [
        # S1 Hook
        (0.52, "interface/drop_001.ogg", 0.13),
        (1.04, "interface/drop_002.ogg", 0.11),
        (1.57, "interface/drop_001.ogg", 0.09),
        (2.09, "interface/drop_002.ogg", 0.08),
        # S2 Drop 1
        (4.174, "impact/impactSoft_heavy_003.ogg", 0.22),
        (4.174, "impact/impactBell_heavy_000.ogg", 0.13),
        (7.304, "ui/click2.ogg", 0.15),
        (7.380, "interface/bong_001.ogg", 0.12),
        # S3 Customise & Combos
        (10.435, "impact/impactSoft_medium_001.ogg", 0.13),
        (12.000, "interface/click_002.ogg", 0.09),
        (12.522, "interface/click_003.ogg", 0.09),
        (13.043, "interface/click_005.ogg", 0.09),
        (14.609, "ui/click2.ogg", 0.14),
        (14.700, "interface/drop_001.ogg", 0.11),
        # S4 Checkout & Rewards
        (16.696, "impact/impactSoft_medium_002.ogg", 0.13),
        (18.261, "interface/bong_001.ogg", 0.13),
        # S5 Smart Till Routing
        (20.870, "impact/impactSoft_medium_001.ogg", 0.14),
        (23.400, "casino/card-place-1.ogg", 0.09),
        (24.443, "casino/card-place-2.ogg", 0.09),
        (25.487, "casino/card-place-3.ogg", 0.09),
        (26.530, "casino/card-place-4.ogg", 0.09),
        # S6 Solo & Pre-Order Till
        (29.217, "impact/impactSoft_medium_004.ogg", 0.13),
        (31.304, "interface/bong_001.ogg", 0.12),
        (33.200, "interface/switch_002.ogg", 0.11),
        (33.913, "interface/click_003.ogg", 0.14),
        # S7 Drop 2 Live Kitchen KDS
        (37.565, "impact/impactSoft_heavy_003.ogg", 0.20),
        (37.565, "impact/impactBell_heavy_000.ogg", 0.12),
        (40.696, "interface/click_003.ogg", 0.15),
        (41.739, "interface/bong_001.ogg", 0.15),
        # S8 Customer Live Tracker
        (45.913, "impact/impactSoft_medium_004.ogg", 0.13),
        (48.000, "interface/drop_002.ogg", 0.11),
        (49.043, "interface/drop_001.ogg", 0.13),
        # S9 Owner Command & Recipe Stock
        (54.261, "impact/impactSoft_medium_002.ogg", 0.13),
        # S10 Brand Outro
        (58.435, "impact/impactSoft_medium_001.ogg", 0.13),
        (61.565, "impact/impactBell_heavy_003.ogg", 0.11),
    ]

    mix = music.copy()
    for t_sec, rel_path, gain in sfx_events:
        s_data = load_sfx(rel_path, gain)
        start = int(round(t_sec * SR))
        end = min(N_SAMPLES, start + s_data.shape[0])
        if end > start:
            mix[start:end] += s_data[: end - start]

    ceiling = 0.89
    knee_start = 0.78
    abs_m = np.abs(mix)
    over = abs_m > knee_start
    if np.any(over):
        excess = abs_m[over] - knee_start
        span = ceiling - knee_start
        compressed = knee_start + span * np.tanh(excess / span)
        mix[over] = np.sign(mix[over]) * compressed

    peak = float(np.max(np.abs(mix)))
    if peak > ceiling:
        mix *= ceiling / peak
        peak = float(np.max(np.abs(mix)))

    peak_dbfs = 20.0 * np.log10(peak + 1e-12)
    rms_dbfs = 20.0 * np.log10(float(np.sqrt(np.mean(mix ** 2))) + 1e-12)

    out_wav = WORK_DIR / "audio_master.wav"
    sf.write(out_wav, mix, SR, subtype="PCM_16")

    print(f"Splice offset: {best_offset} samples ({best_offset / SR * 1000:.2f} ms)")
    print(f"Splice correlation: {best_corr:.4f}")
    print(f"Energy frames: {len(energy['bass'])}")
    print(f"Peak: {peak:.4f} ({peak_dbfs:.2f} dBFS)")
    print(f"Integrated RMS: {rms_dbfs:.2f} dBFS")
    print(f"Written: {out_wav} ({mix.shape[0]} samples, {mix.shape[0]/SR:.3f}s)")


if __name__ == "__main__":
    main()
