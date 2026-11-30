import {beacon, campaignVisible, isActive, offerState, outboundUrl, validCampaign} from './catalog.mjs';

const catalog = document.querySelector('#catalog');
const detail = document.querySelector('#detail');
const preview = location.hostname === '127.0.0.1' && location.port === '4317';
const query = new URLSearchParams(location.search);
const campaign = query.getAll('c').length === 1 ? validCampaign(query.get('c')) : null; // un único c válido; otros parámetros (fbclid, utm_*) se ignoran y nunca salen hacia Hotmart
let analytics = {provider: 'none', endpoint: null};

const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function withCampaign(href) {
  if (!campaign) return href;
  const [base, hash] = href.split('#');
  return base + (base.includes('?') ? '&' : '?') + 'c=' + encodeURIComponent(campaign) + (hash ? '#' + hash : '');
}

// Medición anónima y agregada: solo tipo de evento, identificador de catálogo y campaña.
// Sin cookies, sin identificadores de navegador, sin URL ni referrer.
function count(event, target) {
  const payload = campaign ? {event, target, campaign} : {event, target};
  try {
    if (preview) {
      fetch('./__metrics', {method: 'POST', body: JSON.stringify(payload), keepalive: true, credentials: 'omit'}).catch(() => {});
    } else {
      const request = beacon(analytics, event, target, campaign);
      if (request?.kind === 'image') {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = request.url;
      } else if (request?.kind === 'post') {
        navigator.sendBeacon?.(request.url, new Blob([request.body], {type: 'text/plain'}));
      }
    }
  } catch { /* la medición nunca bloquea la navegación */ }
}

function link(label, href, className) {
  const item = make('a', label, className);
  item.href = href;
  return item;
}
function list(items, className) {
  const ul = make('ul', '', className);
  for (const text of items ?? []) ul.append(make('li', text));
  return ul;
}

function renderNextEvent(products) {
  const band = document.querySelector('#proxima');
  const cumbre = products.find(p => p.slug === 'cumbre');
  const open = cumbre?.offers.filter(o => isActive(o) && o.startsOn).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  if (!band || !open?.length) return;
  const first = open[0];
  const sede = first.label.split(' · ')[0];
  const tiers = open.filter(o => o.startsOn === first.startsOn).map(o => o.label.split(' · ')[1]);
  band.querySelector('#proxima-titulo').textContent = 'Cumbre ' + sede;
  band.querySelector('#proxima-texto').textContent = first.note + '. Entradas ' + (tiers.length > 1 ? tiers.slice(0, -1).join(', ') + ' y ' + tiers.at(-1) : tiers[0]) + ' en Hotmart.';
  const cta = band.querySelector('#proxima-cta');
  cta.href = withCampaign('./ficha.html?producto=cumbre');
  cta.addEventListener('click', () => count('click', 'cta-proxima'));
  band.hidden = false;
}

function renderCards(products) {
  for (const product of products) {
    const card = make('article', '', 'card');
    const active = product.offers.filter(o => isActive(o) && o.type === 'checkout').length;
    const chip = make('p', active ? active + (active === 1 ? ' opción disponible' : ' opciones disponibles') : 'Sin opciones disponibles ahora', active ? 'chip' : 'chip off');
    const view = link('Ver modalidades', withCampaign('./ficha.html?producto=' + encodeURIComponent(product.slug)), 'card-link');
    view.setAttribute('aria-label', 'Ver modalidades de ' + product.name);
    view.addEventListener('click', () => count('click', product.slug));
    card.append(make('p', product.category, 'eyebrow'), make('h3', product.name), make('p', product.summary, 'card-summary'), list(product.details, 'ticks'), chip, view);
    catalog.append(card);
  }
}

function renderOffer(offer) {
  const option = make('li', '', 'option');
  const state = offerState(offer);
  const href = outboundUrl(offer, campaign);
  const head = make('div', '', 'option-head');
  head.append(make('strong', offer.label), make('span', state, href ? 'chip' : 'chip off'));
  option.append(head);
  if (offer.note) option.append(make('p', offer.note, 'option-note'));
  if (href) {
    const primary = offer.type === 'checkout';
    const go = link(primary ? 'Ir al pago en Hotmart' : 'Ver la página del programa', href, primary ? 'button' : 'button ghost-dark');
    go.rel = 'sponsored noopener noreferrer';
    go.setAttribute('aria-label', (primary ? 'Ir al pago en Hotmart: ' : 'Ver la página del programa: ') + offer.label + ' (enlace de afiliado)');
    go.addEventListener('click', () => count('click', offer.key));
    option.append(go, make('p', 'Enlace de afiliado independiente · se abre Hotmart', 'micro'));
  }
  if (preview) {
    const diag = make('p', '', 'diag');
    diag.textContent = 'Prueba local · ' + offer.key + ' · ' + offer.variantId + (offer.block ? ' · Bloqueo: ' + offer.block : '') + (href ? ' · Salida: ' + href : '');
    option.append(diag);
  }
  return option;
}

function renderDetail(product) {
  const title = detail.querySelector('h1');
  if (!product) {
    title.textContent = 'Ficha no disponible';
    detail.append(link('Ver programas', withCampaign('./index.html#programas'), 'button'));
    return;
  }
  document.title = product.name + ' · Eleva tu Horizonte';
  const head = make('header', '', 'detail-head');
  title.textContent = product.name;
  head.append(make('p', product.category, 'eyebrow'), title, make('p', product.summary, 'lead'), list(product.details, 'ticks'));
  detail.append(head, make('h2', 'Modalidades'));
  const active = product.offers.filter(o => isActive(o));
  const rest = product.offers.filter(o => !isActive(o));
  const options = make('ul', '', 'options');
  for (const offer of active) options.append(renderOffer(offer));
  if (!active.length) options.append(make('li', 'Ahora no hay modalidades disponibles desde esta página.', 'option empty'));
  detail.append(options);
  if (rest.length) {
    const more = make('details', '', 'more');
    more.append(make('summary', 'Otras modalidades no disponibles (' + rest.length + ')'));
    const others = make('ul', '', 'options');
    for (const offer of rest) others.append(renderOffer(offer));
    more.append(others);
    detail.append(more);
  }
  const before = make('aside', '', 'before');
  before.append(make('h2', 'Antes de pagar'), list([
    'Confirma en Hotmart el precio final, la moneda y los impuestos de tu país.',
    'Revisa si la modalidad se renueva y cuál es el plazo de garantía.',
    'Paga solo en Hotmart. Nunca por transferencia ni a cuentas personales.',
    'Eleva tu Horizonte puede recibir una comisión si compras con estos enlaces de afiliado.'
  ], 'ticks'));
  detail.append(before);
}

function mountVideo(media) {
  const film = document.querySelector('#film');
  if (!film) return;
  const caption = document.querySelector('#video-caption');
  const showFallbackCaption = () => {
    caption.textContent = 'Mi experiencia en la Cumbre de Santiago, en mis palabras. Miguel Arias, embajador independiente. Reflexión personal; no es una promesa de resultados.';
  };
  if (!media || !(preview || media.enabled)) return showFallbackCaption();
  const video = make('video');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'none';
  video.poster = media.poster;
  video.src = media.video;
  video.setAttribute('aria-label', 'Yo también desconfié: video de Miguel Arias, embajador independiente de Millonarios Conscientes, con subtítulos integrados');
  video.addEventListener('play', () => count('click', 'video'), {once: true});
  const fallback = [...film.childNodes];
  video.addEventListener('error', () => {
    film.classList.remove('has-video');
    film.replaceChildren(...fallback);
    showFallbackCaption();
  }, {once: true});
  film.classList.add('has-video');
  film.replaceChildren(video);
  if (preview && !media.enabled) caption.textContent += ' Vista local: publicación del video pendiente de autorización.';
}

function wireInternalLinks() {
  if (!campaign) return;
  for (const a of document.querySelectorAll('a[href^="./"]')) a.href = withCampaign(a.getAttribute('href'));
}

function renderCampaign(c) {
  const band = document.querySelector('#campana');
  if (!band || !campaignVisible(c)) return;
  band.querySelector('#campana-eyebrow').textContent = c.eyebrow ?? '';
  band.querySelector('#campana-titulo').textContent = c.title ?? '';
  band.querySelector('#campana-texto').textContent = c.text ?? '';
  const cta = band.querySelector('#campana-cta');
  cta.textContent = c.cta ?? 'Reservar';
  cta.href = c.url; // el clic se cuenta con data-track="cta-campana"
  band.hidden = false;
  const hideWhenExpired = () => {
    const remaining = Date.parse(c.until) - Date.now();
    if (!campaignVisible(c)) {
      band.hidden = true;
      cta.removeAttribute('href');
    } else {
      setTimeout(hideWhenExpired, Math.max(1, Math.min(remaining, 2_147_483_647)));
    }
  };
  hideWhenExpired();
}

async function load() {
  if (preview) document.body.prepend(make('p', 'Vista local de pruebas · los clics se registran en el contador local', 'preview'));
  const [siteResponse, productsResponse] = await Promise.all([
    fetch('./site.json', {credentials: 'omit'}), fetch('./products.json', {credentials: 'omit'})
  ]);
  if (!productsResponse.ok) throw Error('catálogo');
  const site = siteResponse.ok ? await siteResponse.json() : {};
  analytics = site.analytics ?? analytics;
  const note = document.querySelector('#measure-note');
  if (note && (preview || analytics.provider !== 'none')) {
    note.textContent = 'Cuenta visitas y clics de forma anónima y agregada (qué botón, cuántas veces y el código de campaña del enlace), sin identificarte ni guardar datos en tu navegador.';
  }
  mountVideo(site.media);
  wireInternalLinks();
  renderCampaign(site.campaign);
  const {products} = await productsResponse.json();
  const selected = query.get('producto');
  const product = detail ? products.find(item => item.slug === selected) : null;
  if (catalog) { renderNextEvent(products); renderCards(products); }
  if (detail) renderDetail(product);
  if (catalog || product) count('visit', product?.slug ?? 'home');
  for (const el of document.querySelectorAll('[data-track]')) el.addEventListener('click', () => count('click', el.dataset.track));
}

load().catch(() => (catalog ?? detail)?.append(make('p', 'El catálogo no está disponible ahora. Intenta recargar la página.', 'notice')));
