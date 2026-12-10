// Cliente de la API privada del panel web (doj-web/api/bot.php), con «modo sin web»:
//  · Si la web no responde (caída, sin internet, bloqueo del hosting como el «Security Checkpoint» de Vercel,
//    clave rechazada…), el bot sigue funcionando:
//      - lo que LEE de la web (tipos de ticket, configuración) sale de una copia local (datos/cache-web.json);
//      - lo que GUARDA en la web (tickets, sanciones, bajas, rangos, anuncios…) se apunta en un buzón
//        (datos/pendientes-web.json) y se entrega en orden en cuanto la web vuelve, aunque el bot se reinicie.
//  · Cada envío lleva un identificador único (_idem): si la web ya lo había recibido, no lo apunta dos veces.
//  · Mientras la web falla se espera cada vez más entre intentos (15 s → 5 min) en vez de insistir cada 10 s,
//    que es justo lo que hace que un hosting bloquee al bot.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { WEB } from '../config.mjs';

const DIR = new URL('../datos/', import.meta.url);
mkdirSync(DIR, { recursive: true });
const leer = (f, def) => { try { return JSON.parse(readFileSync(new URL(f, DIR), 'utf8')); } catch { return def; } };
const guardar = (f, v) => { const tmp = new URL(f + '.tmp', DIR); writeFileSync(tmp, JSON.stringify(v)); renameSync(tmp, new URL(f, DIR)); };

const CACHEABLES = new Set(['ticket_config', 'config']);
const cache = leer('cache-web.json', {});
const buzon = leer('pendientes-web.json', { items: [], resueltos: {} });
const guardarBuzon = () => { try { guardar('pendientes-web.json', buzon); } catch (e) { console.error('No puedo guardar el buzón de la web:', e.message); } };

// ── Estado de la conexión ─────────────────────────────────────────────────────
const ESPERAS = [15e3, 30e3, 60e3, 120e3, 300e3];
let fallos = 0, pausaHasta = 0, ultimoError = '', desde = null;
let log = (...a) => console.log(...a);
const oyentes = { caida: [], vuelta: [] };

/** Dónde avisar de envíos rechazados (canal de log del bot). */
export const setLogger = fn => { log = fn; };
/** fn(motivo) al caer la conexión · fn(desdeFecha) al volver. */
export const alCambiarConexion = (evento, fn) => oyentes[evento].push(fn);
export const estadoWeb = () => ({
  enLinea: fallos === 0, desde, ultimoError, pendientes: buzon.items.length,
  reintentoEn: Math.max(0, pausaHasta - Date.now()),
});

class ErrorRed extends Error {}

function falla(motivo) {
  fallos++; ultimoError = motivo;
  pausaHasta = Date.now() + ESPERAS[Math.min(fallos - 1, ESPERAS.length - 1)];
  if (fallos === 1) { desde = new Date(); for (const f of oyentes.caida) Promise.resolve().then(() => f(motivo)).catch(() => {}); }
  throw new ErrorRed(motivo);
}
function recupera() {
  if (!fallos) return;
  const caidaDesde = desde; fallos = 0; pausaHasta = 0; desde = null; ultimoError = '';
  for (const f of oyentes.vuelta) Promise.resolve().then(() => f(caidaDesde)).catch(() => {});
  if (buzon.items.length) programarVaciado(500);
}

/** Una petición. Devuelve el JSON de la web (ok true/false) o lanza ErrorRed si no se ha podido hablar con ella. */
async function llamar(accion, datos, idem) {
  if (Date.now() < pausaHasta) throw new ErrorRed(ultimoError || 'la web no responde');
  let r, texto;
  try {
    r = await fetch(WEB.DOJ_WEB_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Bot-Token': WEB.DOJ_WEB_TOKEN, 'User-Agent': 'DOJ-Siega-Bot/1.0 (bot de Discord del DOJ)' },
      body: JSON.stringify({ accion, ...datos, ...(idem ? { _idem: idem } : {}) }),
      signal: AbortSignal.timeout(15000),
    });
    texto = await r.text();
  } catch (e) {
    falla(e.name === 'TimeoutError' ? 'la web tarda demasiado en responder' : `no se puede conectar (${e.cause?.code || e.message})`);
  }
  let j = null; try { j = JSON.parse(texto); } catch { }
  if (!j || typeof j !== 'object') {
    falla(r.status === 403 && /Security Checkpoint|challenge/i.test(texto)
      ? 'el hosting (Vercel) está bloqueando al bot con su «Security Checkpoint»'
      : `la web respondió ${r.status} sin datos`);
  }
  if (r.status === 401) falla('la web no acepta la clave del bot (DOJ_WEB_TOKEN del bot ≠ DOJ_BOT_TOKEN de la web)');
  if (r.status >= 500) falla(`error de la web (${r.status}): ${j.error || 'sin detalle'}`);
  recupera();
  return j;
}

const sinWeb = e => ({ ok: false, sinWeb: true, error: `Sin conexión con la web: ${e.message}` });

/**
 * Llamada que necesita la respuesta en el momento. Nunca lanza.
 * Si la web no responde: las lecturas (tipos de ticket, configuración) salen de la copia local
 * ({…, desdeCache:true}); el resto devuelve {ok:false, sinWeb:true, error}.
 */
export async function web(accion, datos = {}) {
  if (!WEB.DOJ_WEB_API || !WEB.DOJ_WEB_TOKEN) {
    if (CACHEABLES.has(accion) && cache[accion]) return { ...cache[accion], desdeCache: true };
    return { ok: false, sinWeb: true, error: 'Falta DOJ_WEB_TOKEN (la clave del bot para la web)' };
  }
  try {
    const j = await llamar(accion, datos);
    if (j.ok && CACHEABLES.has(accion)) { cache[accion] = j; try { guardar('cache-web.json', cache); } catch { } }
    return j;
  } catch (e) {
    if (!(e instanceof ErrorRed)) return { ok: false, error: e.message };
    if (CACHEABLES.has(accion) && cache[accion]) return { ...cache[accion], desdeCache: true };
    return sinWeb(e);
  }
}

/**
 * Llamada que GUARDA algo en la web y puede esperar. Nunca lanza.
 * Si la web no responde (o hay envíos anteriores esperando, para respetar el orden) se apunta en el buzón
 * y devuelve {ok:true, diferido:true, idem}. Al entregarse se ejecuta lo registrado con alEntregar().
 * En los datos se puede poner {$ref: idem} para usar el id que la web devuelva a un envío anterior del buzón.
 */
export async function webDiferida(accion, datos = {}, meta = {}) {
  const idem = randomUUID();
  if (WEB.DOJ_WEB_API && WEB.DOJ_WEB_TOKEN && !buzon.items.length && !tieneRefs(datos)) {
    try { return { ...(await llamar(accion, datos, idem)), idem }; }
    catch (e) { if (!(e instanceof ErrorRed)) return { ok: false, error: e.message }; }
  }
  buzon.items.push({ idem, accion, datos, meta, fecha: new Date().toISOString(), intentos: 0 });
  guardarBuzon();
  programarVaciado(Math.max(1000, pausaHasta - Date.now()));
  return { ok: true, diferido: true, idem };
}

/** Añade datos (p. ej. el canal creado después) a un envío que sigue en el buzón. */
export function completarPendiente(idem, meta) {
  const it = buzon.items.find(x => x.idem === idem);
  if (it) { Object.assign(it.meta, meta); guardarBuzon(); }
}

const tieneRefs = v => !!v && typeof v === 'object' && (v.$ref !== undefined || Object.values(v).some(tieneRefs));
const resolverRefs = v => {
  if (!v || typeof v !== 'object') return v;
  if (v.$ref !== undefined) {
    const id = buzon.resueltos[v.$ref]?.id;
    if (id === undefined || id === true) throw new Error('el envío del que depende no se pudo guardar');
    return id;
  }
  return Array.isArray(v) ? v.map(resolverRefs) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolverRefs(x)]));
};

// ── Entrega del buzón ─────────────────────────────────────────────────────────
const alEntregarFns = {};
/** fn(respuesta, meta, item) se ejecuta cuando un envío del buzón llega a la web (respuesta.ok puede ser false). */
export const alEntregar = (accion, fn) => { alEntregarFns[accion] = fn; };

let temporizador = null, vaciando = false;
function programarVaciado(ms) {
  if (temporizador || !buzon.items.length) return;
  temporizador = setTimeout(() => { temporizador = null; vaciarBuzon(); }, ms);
}

/** Entrega en orden lo pendiente. Se para al primer fallo de conexión y se reprograma. */
export async function vaciarBuzon() {
  if (vaciando || !buzon.items.length) return;
  if (!WEB.DOJ_WEB_API || !WEB.DOJ_WEB_TOKEN) return;
  vaciando = true;
  let entregados = 0;
  try {
    while (buzon.items.length) {
      const it = buzon.items[0];
      let resp;
      try { resp = await llamar(it.accion, resolverRefs(it.datos), it.idem); }
      catch (e) {
        if (e instanceof ErrorRed) { it.intentos++; guardarBuzon(); break; }
        resp = { ok: false, error: e.message };   // no se puede enviar (depende de otro que falló): se descarta
      }
      buzon.items.shift();
      buzon.resueltos[it.idem] = { id: resp.ok ? (resp.id ?? true) : undefined, t: Date.now() };
      guardarBuzon(); entregados++;
      if (!resp.ok) log(`Envío pendiente a la web rechazado (${it.accion}, del ${it.fecha.slice(0, 16).replace('T', ' ')}): ${resp.error}`);
      try { await alEntregarFns[it.accion]?.(resp, it.meta, it); }
      catch (e) { log(`Tras entregar ${it.accion} a la web: ${e.message}`); }
    }
  } finally {
    vaciando = false;
    const limite = Date.now() - 7 * 864e5;
    for (const [k, v] of Object.entries(buzon.resueltos)) if (v.t < limite) delete buzon.resueltos[k];
    if (entregados) { guardarBuzon(); console.log(`Buzón de la web: ${entregados} envío(s) entregado(s), quedan ${buzon.items.length}`); }
    programarVaciado(Math.max(1000, pausaHasta - Date.now()));
  }
}
// Lo que quedó pendiente de la vez anterior (el bot se reinició sin web)
programarVaciado(5000);

/** URL pública del panel: la que diga la web (Ajustes) o la de web.env. */
let urlWeb = cache.config?.url ? String(cache.config.url).replace(/\/$/, '') : null;
export const setUrlWeb = u => { if (u) urlWeb = String(u).replace(/\/$/, ''); };
export const urlPanel = (ruta = 'manual/entrar') => (urlWeb ? `${urlWeb}/${ruta}` : (WEB.DOJ_PANEL_URL || '').replace(/manual\/entrar$/, ruta));
