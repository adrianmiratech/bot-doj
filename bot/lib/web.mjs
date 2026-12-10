// Cliente de la API privada del panel web (doj-web/api/bot.php).
import { WEB } from '../config.mjs';

// Si el hosting (p. ej. el «Security Checkpoint» de Vercel) bloquea al bot, se deja de insistir un rato:
// seguir llamando cada 10 s solo alarga el bloqueo.
let pausaHasta = 0;
const PAUSA_MS = 5 * 60 * 1000;

/** Llama a una acción de la API. Nunca lanza: devuelve {ok:false, error} si algo falla. */
export async function web(accion, datos = {}) {
  if (!WEB.DOJ_WEB_API || !WEB.DOJ_WEB_TOKEN) return { ok: false, error: 'web.env sin configurar' };
  if (Date.now() < pausaHasta) return { ok: false, error: 'El hosting de la web está bloqueando al bot; reintento en unos minutos' };
  try {
    const r = await fetch(WEB.DOJ_WEB_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Bot-Token': WEB.DOJ_WEB_TOKEN, 'User-Agent': 'DOJ-Siega-Bot/1.0 (bot de Discord del DOJ)' },
      body: JSON.stringify({ accion, ...datos }),
      signal: AbortSignal.timeout(10000),
    });
    const texto = await r.text();
    let j = null; try { j = JSON.parse(texto); } catch { }
    if (!j && r.status === 403 && /Security Checkpoint|challenge/i.test(texto)) {
      pausaHasta = Date.now() + PAUSA_MS;
      return { ok: false, error: 'Vercel ha bloqueado al bot con su «Security Checkpoint» (403). Reintento en 5 minutos' };
    }
    return j ?? { ok: false, error: `La web respondió ${r.status}` };
  } catch (e) {
    return { ok: false, error: `No se pudo conectar con la web (${e.name === 'TimeoutError' ? 'tiempo agotado' : e.message})` };
  }
}

/** URL pública del panel: la que diga la web (Ajustes) o la de web.env. */
let urlWeb = null;
export const setUrlWeb = u => { if (u) urlWeb = String(u).replace(/\/$/, ''); };
export const urlPanel = (ruta = 'manual/entrar') => (urlWeb ? `${urlWeb}/${ruta}` : (WEB.DOJ_PANEL_URL || '').replace(/manual\/entrar$/, ruta));
