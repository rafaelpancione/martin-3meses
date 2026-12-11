// Edite só este arquivo para mudar textos, data, local e imagens do convite.
// Local vazio = a página mostra "Local: avisaremos em breve" e esconde o botão de mapa.
// mapaUrl: cole o link "Compartilhar" do Google Maps (ex.: https://maps.app.goo.gl/...).
// O botão "Abrir no mapa" só aparece quando mapaUrl estiver preenchido.
window.CONVITE = {
  bebe: 'Martin',
  titulo: 'Mêsversário do Martin',
  meses: 3,
  inicio: '2026-12-19T13:00:00-03:00',
  fim: '2026-12-19T17:00:00-03:00',
  dataTexto: 'Sábado, 19 de dezembro',
  horaTexto: 'A partir das 13h',
  local: {
    nome: '',
    endereco: 'Rua José Ferreira de Freitas, 32 — Vila São Jorge, Apucarana – PR',
    mapaUrl: 'https://www.google.com/maps/search/?api=1&query=Rua%20Jos%C3%A9%20Ferreira%20de%20Freitas%2C%2032%20-%20Vila%20S%C3%A3o%20Jorge%2C%20Apucarana%20-%20PR'
  },
  assinatura: 'Com carinho, família do Martin 💚',
  urlConvite: 'https://rafaelpancione.github.io/martin-3meses/',
  // Poses do personagem (PNG/WebP com fundo transparente, todas no mesmo tamanho e alinhamento).
  // Pose vazia ou ausente usa "maroto". Sem a versão "piscando", o piscar desliga.
  // Basta uma imagem em "maroto" para o convite funcionar.
  imagens: {
    espiando: 'assets/img/grinch-espiando.webp',
    maroto: 'assets/img/grinch-maroto.webp',
    marotoPiscando: 'assets/img/grinch-maroto-piscando.webp',
    agarrando: 'assets/img/grinch-agarrando.webp',
    surpreso: 'assets/img/grinch-surpreso.webp',
    feliz: 'assets/img/grinch-feliz.webp',
    felizPiscando: 'assets/img/grinch-feliz-piscando.webp',
    foto: 'assets/img/martin-1.jpg',
    fotoPlaceholder: 'assets/img/martin-placeholder.svg'
  }
};
