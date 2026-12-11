# Convite · Mêsversário do Martin (3 meses) 🎄

Convite interativo em página estática (HTML + CSS + JS puro, sem build). Abre por link no WhatsApp:
capa com envelope → o Grinch tenta roubar o convite → o coração dele cresce → cartão com data, local e agenda.

Publicado em `https://rafaelpancione.github.io/martin-3meses/` (GitHub Pages, branch principal, pasta raiz).

## Ver no computador

```sh
python -m http.server 8765
# abra http://localhost:8765/
```

Atalhos de teste: `?cena=0` … `?cena=4` abre direto numa cena; `&mudo=1` não liga o áudio.
Ex.: `http://localhost:8765/?cena=4&mudo=1`.

## O que editar

Quase tudo fica em **`assets/js/config.js`**:

| campo | para quê |
|---|---|
| `titulo`, `meses`, `dataTexto`, `horaTexto`, `assinatura` | textos do cartão |
| `inicio`, `fim` | horário do evento (usado no Google Agenda e na contagem regressiva). O término às 17h é uma suposição |
| `local.nome`, `local.endereco` | endereço mostrado no cartão. Vazio = "Local: avisaremos em breve" |
| `local.mapaUrl` | link do botão "Abrir no mapa" (o botão só aparece se estiver preenchido) |
| `imagens.*` | caminhos da foto e do personagem |

### Trocar a foto do Martin
Salve a foto como `assets/img/martin.jpg` (quadrada, ~720×720, até ~150 KB). Se o arquivo não existir ou não
carregar, a página usa o desenho `assets/img/martin-placeholder.svg`.

### Trocar o personagem
O personagem aparece sempre como imagem comum. Basta trocar `assets/img/personagem.svg` (rabugento) e
`assets/img/personagem-feliz.svg` (feliz), ou apontar `imagens.personagem` / `imagens.personagemFeliz` para um
PNG/WebP com fundo transparente, formato retrato ~3:4, corpo inteiro, olhando um pouco para a esquerda.
As animações mexem na "caixa" da imagem, então qualquer arquivo funciona.

### Mudou data, horário ou endereço?
1. Edite `assets/js/config.js`.
2. Edite também `assets/martin-3meses.ics` (é o arquivo que o iPhone abre em "Salvar na agenda"): campos
   `DTSTART`/`DTEND` em UTC (13h em Brasília = `160000Z`) e `LOCATION` (vírgulas escritas como `\,`).
3. Se mudar data/hora, regenere as falas e a thumb (abaixo).

## Áudio

Arquivos em `assets/audio/` (falas, duas músicas em loop e efeitos). Tudo toca via Web Audio (funciona no iPhone,
inclusive com a chave de silencioso no iOS 17+). Se algum arquivo faltar, o convite segue só com os balões.
Scripts de geração em `tools/audio/` (`gerar-falas.py`, `gerar-musica.py`).

## Prévia do WhatsApp (thumb)

`assets/img/thumb.jpg` (1200×630) é gerada a partir de `tools/thumb/thumb.html` (Git Bash, na raiz):

```sh
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=4000 \
  --screenshot="$PWD/thumb.png" "file:///$PWD/tools/thumb/thumb.html"
ffmpeg -y -v error -i thumb.png -q:v 4 assets/img/thumb.jpg && rm thumb.png
```

O WhatsApp guarda a prévia em cache: depois de trocar a thumb, compartilhe o link com um sufixo novo
(ex.: `…/martin-3meses/?v=2`).

## Direitos autorais

O personagem é uma ilustração original (monstrinho verde de gorro), feita do zero em SVG; a trilha é sintetizada.
Nenhuma arte, música ou frase oficial do Grinch é usada. A página tem `noindex` (tem endereço e foto de bebê).
