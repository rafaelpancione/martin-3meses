# Convite · Mêsversário do Martin (3 meses) 🎄

Convite interativo em página estática (HTML + CSS + JS puro, sem build). Abre por link no WhatsApp:
capa com envelope → o Grinch quer roubar a festa → o coração dele cresce → cartão com data, local, agenda e
as últimas falas do Grinch (convite → data → final).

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
| `imagens.*` | caminhos da foto e das poses do personagem |

### Trocar a foto do Martin
Salve a foto como `assets/img/martin-1.jpg` (quadrada, ~720×720, até ~150 KB; rosto centralizado, porque ela
aparece recortada em círculo) ou aponte `imagens.foto` para o novo arquivo. Se o arquivo não existir ou não
carregar, a página usa o desenho `assets/img/martin-placeholder.svg`.

### Trocar o personagem (poses)
Todas as aparições do personagem são imagens comuns (`<img>`); as animações mexem só na "caixa" da imagem.
As poses ficam em `imagens` no `config.js`:

| chave | onde aparece |
|---|---|
| `espiando` | capa: cabeça + mãos apoiadas no monte de neve. A **borda de baixo** da imagem é a linha onde as mãos se apoiam |
| `maroto` (+ `marotoPiscando`) | cena 1 e cantinho do cartão durante a fala "convite" |
| `agarrando` | cena 2, com o envelope encaixado nos braços |
| `surpreso` | cena 3, quando aparece a foto |
| `feliz` (+ `felizPiscando`) | cena 3 com o coração nas mãos, e cartão a partir da fala "data" |

Regras de fallback (para a troca ficar fácil):
- pose vazia ou ausente usa `maroto` (inclusive `feliz`); **uma única imagem em `maroto` já basta**;
- sem a versão `…Piscando`, o piscar daquela pose desliga (e ele também desliga com "reduzir movimento").

Formato esperado: PNG/WebP com fundo transparente. As poses de corpo inteiro devem ter **o mesmo tamanho e o mesmo
alinhamento** (hoje 624×936, personagem em pé com os pés na base). O envelope da cena 2 e o coração da cena 3 são
encaixados pelas posições dos braços/mãos das imagens atuais (recortes `.front-agarrando` e `.front-feliz` em
`assets/css/convite.css`); com imagens bem diferentes, ajuste esses recortes e as posições `.prop-env` / `.heart`.

### Mudou data, horário ou endereço?
1. Edite `assets/js/config.js`.
2. Edite também `assets/martin-3meses.ics` (é o arquivo que o iPhone abre em "Salvar na agenda"): campos
   `DTSTART`/`DTEND` em UTC (13h em Brasília = `160000Z`) e `LOCATION` (vírgulas escritas como `\,`).
3. Se mudar data/hora, regenere as falas e a thumb (abaixo).

## Áudio

Arquivos em `assets/audio/` (falas, duas músicas em loop e efeitos). Tudo toca via Web Audio (funciona no iPhone,
inclusive com a chave de silencioso no iOS 17+). Se algum arquivo faltar, o convite segue só com os balões.
Scripts de geração em `tools/audio/` (`gerar-falas.py`, `gerar-musica.py`).

Ao regravar as falas, atualize em `assets/js/convite.js` as durações `dur` de `LINES` (usadas só se o áudio não
carregar) e `HEART_TIMES` (segundos, contados do início da fala "coracao", em que o coração cresce).

## Versão de cache (`ASSET_VERSION`)

Navegadores (e o WhatsApp) guardam arquivos em cache pelo endereço. Por isso, **ao trocar um arquivo mantendo o
mesmo nome** (falas, poses, foto, CSS ou JS), suba o número da versão:

1. `const ASSET_VERSION = '3'` no topo de `assets/js/convite.js` — vira `?v=3` em todos os áudios e nas imagens
   do personagem e da foto vindas do `config.js`;
2. o mesmo número, à mão, nos `?v=3` de `convite.css`, `config.js` e `convite.js` dentro do `index.html`.

Arquivos com nome novo (como a thumb) não precisam disso.

## Prévia do WhatsApp (thumb)

`assets/img/thumb-v4.jpg` (1200×630) é gerada a partir de `tools/thumb/thumb.html` (Git Bash, na raiz):

```sh
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=4000 \
  --screenshot="$PWD/thumb.png" "file:///$PWD/tools/thumb/thumb.html"
ffmpeg -y -v error -i thumb.png -q:v 4 assets/img/thumb-v4.jpg && rm thumb.png
```

O WhatsApp guarda a prévia em cache **pela URL da imagem e da página**: ao refazer a thumb, salve com um nome novo
(ex.: `thumb-v5.jpg`), atualize `og:image` no `index.html` e compartilhe o link com um sufixo novo
(ex.: `…/martin-3meses/?v=5`).

## Direitos autorais

O personagem é um filhote de monstrinho verde original (imagens enviadas pela família); a trilha é sintetizada.
Nenhuma arte, música ou frase oficial do Grinch é usada. A página tem `noindex` (tem endereço e foto de bebê).
