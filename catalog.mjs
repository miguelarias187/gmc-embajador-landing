// Reglas de estado y activación de variantes. Sin dependencias; se usa en el navegador y en las pruebas.
export function chileDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Santiago'}).format(now);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HOTLINK = /^https:\/\/go\.hotmart\.com\/[A-Z0-9]+\?ap=[A-Za-z0-9]+$/;
const CAMPAIGN = /^GMC(-[A-Z0-9]{1,16}){1,6}$/;
const CAMPAIGN_CUTOFF = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

export function campaignVisible(c, now = Date.now()) {
  if (c?.enabled !== true || !/^https:\/\/emb\.millonariosconscientes\.eu\/[A-Za-z0-9/_-]+$/.test(c.url ?? '')) return false;
  const day = typeof c.until === 'string' && CAMPAIGN_CUTOFF.exec(c.until)?.[1];
  if (!day) return false;
  const midnight = Date.parse(day);
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== day) return false;
  const until = Date.parse(c.until);
  return Number.isFinite(until) && now < until;
}

// Estado legible de una variante. El orden de las comprobaciones es deliberado:
// un evento terminado o un bloqueo documentado prevalecen sobre cualquier verificación.
export function offerState(offer, today = chileDate()) {
  if (offer.endsOn && today > offer.endsOn) return 'Evento finalizado';
  if (offer.block) return 'No disponible desde esta página';
  if (offer.verification !== 'verified') return 'Destino por verificar';
  if (offer.startsOn && today >= offer.startsOn) return 'Evento en curso · venta cerrada aquí';
  const w = offer.verifiedWindow;
  if (!w || !DAY.test(w.from ?? '') || !DAY.test(w.through ?? '') || today < w.from) return 'Verificación pendiente';
  if (today > w.through) return 'Verificación vencida';
  if (typeof offer.url !== 'string' || !HOTLINK.test(offer.url)) return 'Enlace no disponible';
  return offer.type === 'landing' ? 'Página del programa' : 'Disponible en Hotmart';
}

export const isActive = (offer, today = chileDate()) =>
  ['Disponible en Hotmart', 'Página del programa'].includes(offerState(offer, today));

// URL de salida para una variante activa, o null. Conserva el HotLink exacto y, si hay
// un identificador de campaña válido, añade sck (Hotmart lo transmite sin cambios al checkout).
export function outboundUrl(offer, campaign, today = chileDate()) {
  if (!isActive(offer, today)) return null;
  const sck = validCampaign(campaign) ?? 'GMC-LP';
  return offer.url + '&sck=' + encodeURIComponent(sck);
}

export function validCampaign(value) {
  return typeof value === 'string' && value.length <= 60 && CAMPAIGN.test(value) ? value : null;
}

// Medición pública agregada. Devuelve la petición a enviar o null. Nunca incluye URL, referrer,
// identificadores de navegador ni datos de la persona: solo evento, objetivo de catálogo y campaña.
export function beacon(analytics, event, target, campaign, nonce = Math.random().toString(36).slice(2, 8)) {
  const c = validCampaign(campaign);
  if (!analytics || !/^(visit|click)$/.test(event) || !/^[a-z0-9-]{2,60}$/.test(target)) return null;
  if (analytics.provider === 'goatcounter' && /^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/.test(analytics.endpoint ?? '')) {
    const path = '/' + event + '/' + target + (c ? '/' + c : '');
    return {kind: 'image', url: analytics.endpoint + '?p=' + encodeURIComponent(path) + '&e=' + (event === 'click') + '&r=&rnd=' + nonce};
  }
  if (analytics.provider === 'endpoint' && /^https:\/\/[^\s/]+\/\S*$/.test(analytics.endpoint ?? '')) {
    return {kind: 'post', url: analytics.endpoint, body: JSON.stringify(c ? {event, target, campaign: c} : {event, target})};
  }
  return null;
}

// Compatibilidad con v0.1.0: devuelve el HotLink exacto de un checkout activo.
export function checkout(offer, today = chileDate()) {
  return offer.type === 'checkout' && isActive(offer, today) ? offer.url : null;
}
