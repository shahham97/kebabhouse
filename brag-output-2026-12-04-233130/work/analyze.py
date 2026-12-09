import librosa, numpy as np, json, sys
y, sr = librosa.load(sys.argv[1], sr=22050, mono=True)
tempo, beats = librosa.beat.beat_track(y=y, sr=sr)
bt = librosa.frames_to_time(beats, sr=sr)
rms = librosa.feature.rms(y=y)[0]
t = librosa.frames_to_time(np.arange(len(rms)), sr=sr)
onset = librosa.onset.onset_strength(y=y, sr=sr)
print("tempo", tempo, "nbeats", len(bt))
print("first beats", np.round(bt[:16], 3).tolist())
# per-second loudness profile
for s in range(0, int(t[-1]) + 1, 2):
    m = (t >= s) & (t < s + 2)
    print(f"{s:4d}s rms={rms[m].mean():.3f} onset={onset[m[:len(onset)]].mean():.2f}")
# novelty / section boundaries
S = np.abs(librosa.stft(y))
chroma = librosa.feature.chroma_stft(S=S, sr=sr)
bounds = librosa.segment.agglomerative(np.vstack([chroma, librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=sr))[:20] / 40]), 12)
print("segments", np.round(librosa.frames_to_time(bounds, sr=sr), 2).tolist())
json.dump({"tempo": float(np.atleast_1d(tempo)[0]), "beats": bt.round(3).tolist()}, open(sys.argv[2], "w"))
