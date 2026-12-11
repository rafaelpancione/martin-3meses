"""Gera as falas do personagem no VoiceStudio local, com a voz cadastrada "grinch".

Uso (com o VoiceStudio aberto):  python tools/audio/gerar-falas.py
Só algumas falas:                python tools/audio/gerar-falas.py --so abertura final
Outra voz cadastrada:            python tools/audio/gerar-falas.py --voz <código da voz>

Saída: assets/audio/fala-<id>.mp3  (os WAV crus ficam em .foreman/scratch/voz/)

O texto abaixo é o que a VOZ lê: "Martín" com acento para a pronúncia sair certa e
números por extenso. O texto que aparece nos balões fica em assets/js/convite.js.
"""
import argparse
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "assets" / "audio"
CRU = RAIZ / ".foreman" / "scratch" / "voz"
URL = "http://localhost:3900"

FALAS = {
    "abertura": "Mas o que temos aqui? Um convite? Quem foi que teve a brilhante ideia de fazer uma festa?",
    "roubar": "Uma festa para o Martín?! Três meses?! Três meses de fofura, sorrisos e todo mundo babando por esse bebê? Que coisa mais... irritantemente adorável! Eu devia roubar essa festa!",
    "coracao": "Mas, mas... o quê?! Olhem só essa carinha! Esse sorriso! Ah, não... Estou sentindo uma coisa estranha... Meu coração está crescendo! Três tamanhos! Um para cada mês desse pestinha!",
    "convite": "Está bem! Eu desisto! Não vou roubar a festa... Vou deixar vocês participarem também! Então anotem aí, seus sortudos!",
    "data": "Sábado, dia dezenove de dezembro, a partir das treze horas! Vamos comemorar os três meses do Martín!",
    "final": "E tratem de aparecer! Não é todo dia que o Grinch faz um convite desses.",
    "docinhos": "Apareça! Senão eu roubo todos os docinhos!",
    "cutuca": "Ei! Para de me cutucar!",
    "fofo": "Eu não sou fofo. Fofo é o Martín!",
    "presente": "Presente? Pode deixar comigo! Eu guardo direitinho.",
}

# A voz engole a primeira sílaba átona quando ela abre o áudio ("Está bem" vira "tá bem").
# Para estas falas geramos uma palavra de apoio antes e cortamos o áudio na primeira pausa.
APOIO = {"convite": "Olha só."}

# A voz já vem com o timbre escolhido no VoiceStudio: aqui só nivelamos o volume.
EFEITO = "aresample=44100,highpass=f=60,loudnorm=I=-15:TP=-1.5:LRA=9,afade=t=in:d=0.02"


def sintetizar(texto: str, voz: str, speed: float) -> bytes:
    corpo = json.dumps(
        {"model": "omnivoice", "input": texto, "voice": voz, "language": "pt",
         "speed": speed, "response_format": "wav"},
        ensure_ascii=False,
    ).encode("utf-8")
    pedido = urllib.request.Request(
        f"{URL}/v1/audio/speech",
        data=corpo,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(pedido, timeout=900) as resposta:
        return resposta.read()


def fim_do_apoio(wav: Path) -> float:
    """Instante (s) em que termina a primeira pausa do áudio, logo depois da palavra de apoio."""
    saida = subprocess.run(
        ["ffmpeg", "-v", "info", "-i", str(wav), "-af", "silencedetect=noise=-35dB:d=0.12", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    pausas = re.findall(r"silence_start: (-?[0-9.]+)[\s\S]*?silence_end: (-?[0-9.]+)", saida)
    for inicio, fim in ((float(i), float(f)) for i, f in pausas):
        # a palavra de apoio dura menos de 2 s; uma pausa mais tarde já é da fala de verdade
        if 0.25 < inicio < 2.0:
            return max(inicio, fim - 0.06)
    raise RuntimeError(f"pausa depois da palavra de apoio não encontrada em {wav.name}")


def main() -> int:
    parser = argparse.ArgumentParser()
    # Use o CÓDIGO da voz (coluna voice_id em /v1/audio/voices), não o nome: o VoiceStudio 0.5.6
    # instalado ignora nomes e cai numa voz genérica sem dar erro. 016a0498 = perfil "grinch".
    parser.add_argument("--voz", default="016a0498")
    parser.add_argument("--speed", type=float, default=1.0)
    parser.add_argument("--so", nargs="*", help="gera apenas estes ids")
    args = parser.parse_args()

    SAIDA.mkdir(parents=True, exist_ok=True)
    CRU.mkdir(parents=True, exist_ok=True)
    for chave, texto in FALAS.items():
        if args.so and chave not in args.so:
            continue
        wav = CRU / f"fala-{chave}.wav"
        mp3 = SAIDA / f"fala-{chave}.mp3"
        apoio = APOIO.get(chave)
        wav.write_bytes(sintetizar(f"{apoio} {texto}" if apoio else texto, args.voz, args.speed))
        corte = ["-ss", f"{fim_do_apoio(wav):.3f}"] if apoio else []
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", *corte, "-i", str(wav), "-af", EFEITO,
             "-ac", "1", "-ar", "44100", "-b:a", "96k", str(mp3)],
            check=True,
        )
        print(f"ok  {mp3.relative_to(RAIZ)}  ({mp3.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
