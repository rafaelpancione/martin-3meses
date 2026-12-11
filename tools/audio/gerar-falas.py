"""Gera as falas do personagem no VoiceStudio local e aplica o efeito "rabugento".

Uso (com o VoiceStudio aberto):  python tools/audio/gerar-falas.py
Opcional:  python tools/audio/gerar-falas.py --seed 77 --instruct "male, middle-aged, low pitch"

Saída: assets/audio/fala-<id>.mp3  (os WAV crus ficam em .foreman/scratch/voz/)
"""
import argparse
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "assets" / "audio"
CRU = RAIZ / ".foreman" / "scratch" / "voz"
URL = "http://localhost:3900"

FALAS = {
    "abertura": "Ora, ora, ora! Um convite? Deixa eu ver isso aqui!",
    "roubar": "O quê?! Uma festa para o Martin? Três meses de pura fofura? Eca! Eu vou é roubar esse convite!",
    "coracao": "Mas... espera aí. Olha essa carinha! Ai, não... o meu coração... cresceu três tamanhos! Um para cada mês do Martin!",
    "convite": "Tá bom, tá bom! Você está convidado! Sábado, dia dezenove de dezembro, a partir das treze horas. E nada de se atrasar!",
    "docinhos": "Apareça! Senão eu roubo todos os docinhos! Rá, rá, rá, rá!",
    "cutuca": "Ei! Para de me cutucar!",
    "fofo": "Eu não sou fofo. Fofo é o Martin!",
    "presente": "Presente? Pode deixar comigo! Eu guardo direitinho. Rá, rá, rá!",
}

# Tom mais grave (~ -2 semitons), leve "dobra" de desenho animado, corpo nos graves e volume nivelado.
EFEITO = (
    "asetrate=24000*0.89,aresample=44100,atempo=1.07,"
    "highpass=f=70,"
    "equalizer=f=170:t=q:w=1.0:g=3.5,"
    "equalizer=f=2600:t=q:w=1.2:g=2.5,"
    "aecho=0.85:0.6:14:0.22,"
    "acompressor=threshold=-20dB:ratio=3.5:attack=8:release=140:makeup=3,"
    "loudnorm=I=-15:TP=-1.5:LRA=9,"
    "afade=t=in:d=0.02"
)


def sintetizar(texto: str, instruct: str, seed: int, speed: float) -> bytes:
    corpo = json.dumps(
        {
            "model": "omnivoice",
            "input": texto,
            "voice": "default",
            "instruct": instruct,
            "seed": seed,
            "language": "pt",
            "speed": speed,
            "response_format": "wav",
        },
        ensure_ascii=False,
    ).encode("utf-8")
    pedido = urllib.request.Request(
        f"{URL}/v1/audio/speech",
        data=corpo,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(pedido, timeout=600) as resposta:
        return resposta.read()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--instruct", default="male, elderly, very low pitch")
    parser.add_argument("--seed", type=int, default=1219)
    parser.add_argument("--speed", type=float, default=0.95)
    parser.add_argument("--so", nargs="*", help="gera apenas estes ids")
    args = parser.parse_args()

    SAIDA.mkdir(parents=True, exist_ok=True)
    CRU.mkdir(parents=True, exist_ok=True)
    for chave, texto in FALAS.items():
        if args.so and chave not in args.so:
            continue
        wav = CRU / f"fala-{chave}.wav"
        mp3 = SAIDA / f"fala-{chave}.mp3"
        wav.write_bytes(sintetizar(texto, args.instruct, args.seed, args.speed))
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-af", EFEITO,
             "-ac", "1", "-ar", "44100", "-b:a", "96k", str(mp3)],
            check=True,
        )
        print(f"ok  {mp3.relative_to(RAIZ)}  ({mp3.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
