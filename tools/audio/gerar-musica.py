#!/usr/bin/env python
"""Sintetiza a trilha e os efeitos sonoros do convite natalino (nada e baixado).

Uso:  python tools/audio/gerar-musica.py

Gera em assets/audio/: musica-travessa.mp3, musica-feliz.mp3, sfx-pop.mp3,
sfx-whoosh.mp3, sfx-cresce.mp3, sfx-brilho.mp3, sfx-abre.mp3.
WAVs intermediarios ficam em .foreman/scratch/musica/.

Somente numpy + biblioteca padrao + ffmpeg (subprocess). Deterministico (seed fixa).
"""
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 44100
SEED = 20241225
ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "audio"
WAV_DIR = ROOT / ".foreman" / "scratch" / "musica"

TARGET_LUFS = -20.0
MUSIC_PEAK_CEIL = 10 ** (-2.0 / 20)   # margem sobre o limite de -1.5 dBFS (mp3 pode estourar um pouco)
SFX_PEAK = 10 ** (-3.0 / 20)

# ---------------------------------------------------------------- partitura
# Jingle Bells (dominio publico) em DO maior; (nota, duracao em tempos)
MELODY = (
    [("E4", 1), ("E4", 1), ("E4", 2)] * 2
    + [("E4", 1), ("G4", 1), ("C4", 1.5), ("D4", 0.5), ("E4", 4)]
    + [("F4", 1), ("F4", 1), ("F4", 1.5), ("F4", 0.5)]
    + [("F4", 1), ("E4", 1), ("E4", 1), ("E4", 0.5), ("E4", 0.5)]
    + [("E4", 1), ("D4", 1), ("D4", 1), ("E4", 1), ("D4", 2), ("G4", 2)]
    + [("E4", 1), ("E4", 1), ("E4", 2)] * 2
    + [("E4", 1), ("G4", 1), ("C4", 1.5), ("D4", 0.5), ("E4", 4)]
    + [("F4", 1), ("F4", 1), ("F4", 1.5), ("F4", 0.5)]
    + [("F4", 1), ("E4", 1), ("E4", 1), ("E4", 0.5), ("E4", 0.5)]
    + [("G4", 1), ("G4", 1), ("F4", 1), ("D4", 1), ("C4", 4)]
)
NOTE_MIDI = {"C4": 60, "D4": 62, "E4": 64, "F4": 65, "G4": 67}

# Acordes por compasso: nome -> notas MIDI (voicing medio, ao redor de C4)
CHORDS = {
    "C": [60, 64, 67], "F": [60, 65, 69], "D7": [57, 60, 62, 66], "G7": [55, 59, 62, 65],
    "Cm": [60, 63, 67], "Fm": [60, 65, 68],
}
ROOTS = {"C": 48, "Cm": 48, "F": 53, "Fm": 53, "D7": 50, "G7": 55}   # raiz do baixo (C3 = 48)
PROG_MAJOR = "C C C C F C D7 G7 C C C C F C G7 C".split()
PROG_MINOR = "Cm Cm Cm Cm Fm Cm G7 G7 Cm Cm Cm Cm Fm Cm G7 Cm".split()


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def melody_events(minor):
    """Lista de (tempo_em_beats, midi, duracao_em_beats). Menor: E->Eb (A->Ab nao ocorre)."""
    events, t = [], 0.0
    for name, dur in MELODY:
        m = NOTE_MIDI[name]
        if minor and name.startswith("E"):
            m -= 1
        events.append((t, m, dur))
        t += dur
    assert t == 64, t
    return events


# ---------------------------------------------------------------- sintese
def fade_out(sig, ms=6):
    n = min(len(sig), int(SR * ms / 1000))
    if n > 0:
        sig[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return sig


def partial_tone(f, length, ratios, amps, tau, attack=0.003, gate=None):
    """Soma de senoides com ataque curto e decaimento exponencial (parciais altos decaem mais rapido)."""
    n = int(SR * length)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for k, (r, a) in enumerate(zip(ratios, amps)):
        if f * r > 16000:
            continue
        sig += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (tau / (1 + 0.55 * k)))
    sig *= np.minimum(t / attack, 1.0)
    if gate is not None and gate < length:
        sig = fade_out(sig[: int(SR * gate)].copy())
    return sig


BOX = ([1.0, 2.02, 3.05, 4.18, 5.6], [1.0, 0.45, 0.22, 0.14, 0.07])      # caixinha de musica
CELESTA = ([1.0, 2.0, 2.76, 5.4], [1.0, 0.35, 0.18, 0.08])               # celesta / sininho
WARM = ([1.0, 2.0, 3.0], [1.0, 0.25, 0.08])                              # arpejo suave


def box(f, tau=0.22, gate=None):
    return partial_tone(f, min(2.0, 7 * tau), *BOX, tau=tau, gate=gate)


def celesta(f, tau=0.5, gate=None):
    return partial_tone(f, min(2.5, 7 * tau), *CELESTA, tau=tau, gate=gate)


def pluck(f, tau=0.13, gate=None):
    """Pizzicato: harmonicos com decaimento curto + estalinho de ataque."""
    n = int(SR * min(1.2, 8 * tau))
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for k in range(1, 8):
        if f * k > 14000:
            break
        sig += (1 / k ** 1.2) * np.sin(2 * np.pi * f * k * t) * np.exp(-t / (tau / (1 + 0.5 * (k - 1))))
    sig *= np.minimum(t / 0.002, 1.0)
    if gate is not None and gate < n / SR:
        sig = fade_out(sig[: int(SR * gate)].copy())
    return sig


def bass(f, tau=0.25, gate=None):
    n = int(SR * min(1.5, 6 * tau))
    t = np.arange(n) / SR
    sig = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (tau * 0.5))
           + 0.12 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (tau * 0.3))) * np.exp(-t / tau)
    sig *= np.minimum(t / 0.004, 1.0)
    if gate is not None and gate < n / SR:
        sig = fade_out(sig[: int(SR * gate)].copy())
    return sig


def pad_chord(midis, length):
    """Pad suave: senoides com ataque lento; a cauda cruza o limite do compasso (somada ao proximo)."""
    n = int(SR * length)
    t = np.arange(n) / SR
    env = np.minimum(t / 0.12, 1.0) * np.minimum((length - t) / 0.25, 1.0)
    sig = np.zeros(n)
    for m in midis:
        f = hz(m - 12)
        sig += np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * 2 * f * t)
    return sig * env / len(midis)


def sleigh_bells(rng, accent=1.0):
    """Guizo: rajada curta de ruido passa-alta (~6-9.5 kHz) com decaimento rapido + ressonancias."""
    n = int(SR * 0.14)
    t = np.arange(n) / SR
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    band = (1 / (1 + (6000 / np.maximum(f, 1)) ** 8)) / (1 + (f / 9500) ** 6)
    noise = np.fft.irfft(spec * band, n)
    noise /= np.abs(noise).max()
    sig = noise * np.exp(-t / 0.022)
    for fr, a in ((6350, 0.25), (7480, 0.3), (8820, 0.2)):
        sig += a * np.sin(2 * np.pi * fr * t + rng.uniform(0, 6.28)) * np.exp(-t / 0.035)
    sig *= np.minimum(t / 0.001, 1.0)
    return fade_out(sig, 20) * accent


def tick(rng):
    """Toquinho seco e bem baixinho (estilo bloco de madeira)."""
    n = int(SR * 0.03)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1700 * t) * np.exp(-t / 0.006) * np.minimum(t / 0.001, 1.0)


# ---------------------------------------------------------------- mixagem / reverb
class Mix:
    """Dois barramentos estereo circulares: 'dry' e 'send' (vai para o reverb)."""

    def __init__(self, n):
        self.n = n
        self.dry = np.zeros((2, n))
        self.send = np.zeros((2, n))

    def add(self, t_sec, sig, gain=1.0, pan=0.0, send=0.0):
        """Soma `sig` em t_sec; o que passa do fim do loop volta ao inicio (wrap-around)."""
        start = int(round(t_sec * SR)) % self.n
        ang = (pan + 1) * np.pi / 4
        gl, gr = np.cos(ang) * gain, np.sin(ang) * gain
        pos = 0
        while pos < len(sig):
            m = min(len(sig) - pos, self.n - start)
            seg = sig[pos:pos + m]
            for bus, amt in ((self.dry, 1.0 - send * 0.5), (self.send, send)):
                if amt > 0:
                    bus[0, start:start + m] += seg * gl * amt
                    bus[1, start:start + m] += seg * gr * amt
            pos += m
            start = 0


def circular_reverb(x, wet_lp=5500):
    """Reverb (combs paralelos + 2 allpass) aplicado no dominio da frequencia: e CIRCULAR por construcao,
    entao a cauda do fim do loop cai no inicio sem emenda. x: (canais, N)."""
    n = x.shape[-1]
    f = np.fft.rfftfreq(n, 1 / SR)
    w = 2 * np.pi * f / SR
    comb_ms = ((29.7, 0.80), (37.1, 0.79), (41.1, 0.78), (43.7, 0.77))
    out = np.zeros_like(x)
    spec = np.fft.rfft(x, axis=-1)
    for ch in range(x.shape[0]):
        stretch = 1.0 + 0.037 * ch                      # canal direito ligeiramente diferente (largura)
        h = np.zeros(len(f), dtype=complex)
        for ms, g in comb_ms:
            d = int(ms * stretch * SR / 1000)
            h += 1.0 / (1.0 - g * np.exp(-1j * w * d))
        h /= len(comb_ms)
        for ms, g in ((5.0, 0.5), (1.7, 0.5)):          # allpass para difundir
            d = int(ms * stretch * SR / 1000)
            z = np.exp(-1j * w * d)
            h *= (-g + z) / (1 - g * z)
        h /= (1 + (f / wet_lp) ** 2)                    # amortecimento dos agudos
        out[ch] = np.fft.irfft(spec[ch] * h, n)
    return out


def finalize(mix, wet=0.28):
    return mix.dry + wet * circular_reverb(mix.send) * 3.0


# ---------------------------------------------------------------- arranjos
def render_travessa(rng):
    bpm = 100
    beat = 60.0 / bpm
    n = int(round(64 * beat * SR))
    mix = Mix(n)
    for t, m, dur in melody_events(minor=True):
        ts = t * beat
        v = rng.uniform(0.9, 1.0)
        gate = min(0.55 * dur * beat, 0.9)
        mix.add(ts, pluck(hz(m), tau=0.12, gate=gate), 0.55 * v, pan=-0.15, send=0.25)
        mix.add(ts, box(hz(m + 12), tau=0.16, gate=gate), 0.22 * v, pan=0.25, send=0.6)
    for bar, ch in enumerate(PROG_MINOR):
        root = ROOTS[ch]
        t0 = bar * 4 * beat
        mix.add(t0, bass(hz(root), tau=0.2, gate=0.3), 0.55, pan=0.0, send=0.05)            # tonica
        mix.add(t0 + 2 * beat, bass(hz(root - 5), tau=0.2, gate=0.3), 0.5, pan=0.0, send=0.05)  # quinta
        mix.add(t0 + 1 * beat, tick(rng), 0.05, pan=0.3)
        mix.add(t0 + 3 * beat, tick(rng), 0.05, pan=-0.3)
    # toques de celesta/sininho no fim das frases (compassos 4, 8, 12 e 16)
    for bar in (3, 7, 11, 15):
        t0 = bar * 4 * beat + 3 * beat
        for i, m in enumerate((72, 75, 79) if bar != 15 else (79, 75, 72)):
            mix.add(t0 + i * beat / 3, celesta(hz(m + 12), tau=0.4), 0.16, pan=0.4 - 0.4 * i, send=0.7)
    for bar in (1, 5, 9, 13):
        mix.add(bar * 4 * beat + 2.5 * beat, celesta(hz(91), tau=0.3), 0.1, pan=0.5, send=0.7)
    return finalize(mix, wet=0.30)


def render_feliz(rng):
    bpm = 126
    beat = 60.0 / bpm
    n = int(round(64 * beat * SR))
    mix = Mix(n)
    for t, m, dur in melody_events(minor=False):
        ts = t * beat
        v = rng.uniform(0.92, 1.0)
        mix.add(ts, box(hz(m), tau=0.45), 0.42 * v, pan=-0.1, send=0.35)
        mix.add(ts, celesta(hz(m + 12), tau=0.5), 0.26 * v, pan=0.2, send=0.5)
    for bar, ch in enumerate(PROG_MAJOR):
        t0 = bar * 4 * beat
        root = ROOTS[ch]
        tones = CHORDS[ch]
        mix.add(t0, pad_chord(tones, 4 * beat + 0.1), 0.17, pan=0.0, send=0.4)
        mix.add(t0, bass(hz(root), tau=0.3, gate=0.5), 0.55, send=0.05)
        mix.add(t0 + 2 * beat, bass(hz(root - 5), tau=0.3, gate=0.5), 0.5, send=0.05)
        pattern = (0, 1, 2, 1, 0, 1, 2, 1)
        for i, idx in enumerate(pattern):                  # arpejo suave em colcheias
            m = tones[idx % 3] - 5
            mix.add(t0 + i * beat / 2, partial_tone(hz(m), 0.5, *WARM, tau=0.12), 0.10,
                    pan=-0.4 if i % 2 else 0.4, send=0.4)
    # guizos em todas as colcheias: acento nos tempos, mais fraco nos contratempos
    for i in range(128):
        accent = 0.2 if i % 2 == 0 else 0.1
        if i % 8 == 0:
            accent = 0.26
        mix.add(i * beat / 2, sleigh_bells(rng, 1.0), accent, pan=0.35 if i % 2 else -0.35, send=0.15)
    return finalize(mix, wet=0.25)


# ---------------------------------------------------------------- sfx
def sfx_pop():
    n = int(SR * 0.15)
    t = np.arange(n) / SR
    f = 160 + 900 * np.exp(-t / 0.012)
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.028)
    rng = np.random.default_rng(SEED + 1)
    click = rng.standard_normal(n) * np.exp(-t / 0.002) * 0.3
    sig = sig + np.convolve(click, np.ones(4) / 4, "same")
    sig *= np.minimum(t / 0.0008, 1.0)
    return fade_out(sig, 25)


def sfx_whoosh():
    dur = 0.5
    n = int(SR * dur)
    rng = np.random.default_rng(SEED + 2)
    frame, hop = 1024, 256
    win = np.hanning(frame)
    freqs = np.fft.rfftfreq(frame, 1 / SR)
    out = np.zeros(n + frame)
    noise = rng.standard_normal(n + frame)
    for start in range(0, n, hop):
        s = start / n
        fc = 350 * (4500 / 350) ** s                       # varredura ascendente
        mask = np.exp(-0.5 * (np.log2(np.maximum(freqs, 20) / fc) / 0.9) ** 2)
        seg = np.fft.irfft(np.fft.rfft(noise[start:start + frame] * win) * mask, frame)
        out[start:start + frame] += seg * win
    sig = out[:n]
    t = np.arange(n) / SR
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    return fade_out(sig * env, 15)


def sfx_cresce():
    dur = 0.45
    n = int(SR * dur)
    t = np.arange(n) / SR
    s = t / dur
    f = 230 * 2 ** (1.5 * s) * (1 + 0.035 * np.sin(2 * np.pi * 24 * t) * np.exp(-t / 0.25))   # boing ascendente
    ph = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)
    env = np.minimum(t / 0.006, 1.0) * np.exp(-t / 0.3) * np.minimum((dur - t) / 0.05, 1.0)
    return sig * env


def _reverbed_mono(sig_fn, total):
    """Renderiza em buffer com folga, aplica o reverb circular e corta (sem eco circular audivel)."""
    n = int(SR * (total + 1.5))
    mix = Mix(n)
    sig_fn(mix)
    stereo = finalize(mix, wet=0.3)
    mono = stereo.mean(axis=0)[: int(SR * total)]
    return fade_out(mono, 80)


def sfx_brilho():
    notes = [84, 88, 91, 93, 96, 100, 103, 108]            # C6 E6 G6 A6 C7 E7 G7 C8

    def build(mix):
        for i, m in enumerate(notes):
            mix.add(i * 0.075, celesta(hz(m), tau=0.28), 0.4 * (0.8 + 0.03 * i), pan=-0.5 + i / 7, send=0.5)
        # glissando brilhante por baixo
        n = int(SR * 0.6)
        t = np.arange(n) / SR
        ph = 2 * np.pi * np.cumsum(1500 + 3500 * (t / 0.6)) / SR
        mix.add(0.0, np.sin(ph) * np.sin(np.pi * t / 0.6) ** 2 * 0.06, 1.0, send=0.5)
    return _reverbed_mono(build, 1.2)


def sfx_abre():
    def build(mix):
        rng = np.random.default_rng(SEED + 3)
        chord = [72, 76, 79, 84, 86, 88]                     # C5 E5 G5 C6 D6 E6 (maj add9)
        for i, m in enumerate(chord):
            mix.add(0.04 * i, celesta(hz(m), tau=0.7), 0.35, pan=-0.4 + 0.16 * i, send=0.6)
        for _ in range(14):                                  # brilhos espalhados
            m = int(rng.choice([96, 100, 103, 105, 108]))
            mix.add(rng.uniform(0.1, 1.0), celesta(hz(m), tau=0.18), rng.uniform(0.08, 0.16),
                    pan=rng.uniform(-0.7, 0.7), send=0.6)
        n = int(SR * 0.9)
        t = np.arange(n) / SR
        ph = 2 * np.pi * np.cumsum(800 * 2 ** (2 * t / 0.9)) / SR
        mix.add(0.0, np.sin(ph) * np.sin(np.pi * t / 0.9) ** 2 * 0.05, 1.0, send=0.5)
    return _reverbed_mono(build, 1.5)


# ---------------------------------------------------------------- saida
def write_wav(path, x, ch):
    """x: float em [-1,1]; (N,) mono ou (2,N) estereo."""
    data = x if ch == 1 else x.T
    pcm = np.clip(np.round(data * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def run_ffmpeg(args):
    r = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-nostats"] + args, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return r.stderr


def measure_lufs(wav):
    err = run_ffmpeg(["-i", str(wav), "-af", "ebur128=peak=true", "-f", "null", "-"])
    summary = err[err.rfind("Summary:"):]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary).group(1))


def encode(wav, mp3, bitrate, ch):
    run_ffmpeg(["-i", str(wav), "-codec:a", "libmp3lame", "-b:a", bitrate, "-ar", str(SR), "-ac", str(ch),
                "-map_metadata", "-1", str(mp3)])


def export_music(name, x):
    peak = np.abs(x).max()
    # LUFS: mede num WAV temporario a pico 0.5 e calcula o ganho em numpy
    probe = x * (0.5 / peak)
    tmp = WAV_DIR / f"{name}-probe.wav"
    write_wav(tmp, probe, 2)
    gain = 0.5 / peak * 10 ** ((TARGET_LUFS - measure_lufs(tmp)) / 20)
    y = x * gain
    if np.abs(y).max() > MUSIC_PEAK_CEIL:                    # protege o teto de pico
        gain *= MUSIC_PEAK_CEIL / np.abs(y).max()
        y = x * gain
    # verificacoes pre-export
    n5 = int(SR * 0.005)
    jump = np.abs(y[:, 0] - y[:, -1]).max()
    typical = np.abs(np.diff(y, axis=1)).max()
    print(f"[{name}] N={y.shape[1]} ({y.shape[1] / SR:.4f} s)  pico={np.abs(y).max():.4f}  "
          f"|ultima-primeira|={jump:.2e} (maior passo tipico {typical:.2e})  "
          f"max|primeiros5ms|={np.abs(y[:, :n5]).max():.3e}  max|ultimos5ms|={np.abs(y[:, -n5:]).max():.3e}")
    assert np.abs(y).max() < 1.0, "clipping"
    assert jump < 0.01, "salto na emenda do loop"
    wav = WAV_DIR / f"{name}.wav"
    write_wav(wav, y, 2)
    encode(wav, OUT_DIR / f"{name}.mp3", "112k", 2)
    print(f"[{name}] LUFS do wav final = {measure_lufs(wav):.1f}")


def export_sfx(name, x):
    y = x / np.abs(x).max() * SFX_PEAK
    wav = WAV_DIR / f"{name}.wav"
    write_wav(wav, y, 1)
    encode(wav, OUT_DIR / f"{name}.mp3", "96k", 1)
    print(f"[{name}] {len(y) / SR:.3f} s")


def main():
    WAV_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    export_music("musica-travessa", render_travessa(rng))
    export_music("musica-feliz", render_feliz(rng))
    export_sfx("sfx-pop", sfx_pop())
    export_sfx("sfx-whoosh", sfx_whoosh())
    export_sfx("sfx-cresce", sfx_cresce())
    export_sfx("sfx-brilho", sfx_brilho())
    export_sfx("sfx-abre", sfx_abre())


if __name__ == "__main__":
    main()
