// Cliente de la API privada del panel web (doj-web/api/bot.php).
import { WEB } from '../config.mjs';

/** Llama a una acción de la API. Nunca lanza: devuelve {ok:false, error} si algo falla. */
export async function web(accion, datos = {}) {
  if (!WEB.DOJ_WEB_API || !WEB.DOJ_WEB_TOKEN) return { ok: false, error: 'web.env sin configurar' };
  try {
    const r = await fetch(WEB.DOJ_WEB_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Bot-Token': WEB.DOJ_WEB_TOKEN },
      body: JSON.stringify({ accion, ...datos }),
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json().catch(() => null);
    return j ?? { ok: false, error: `La web respondió ${r.status}` };
  } catch (e) {
    return { ok: false, error: `No se pudo conectar con la web (${e.name === 'TimeoutError' ? 'tiempo agotado' : e.message})` };
  }
}

/** URL pública del panel: la que diga la web (Ajustes) o la de web.env. */
let urlWeb = null;
export const setUrlWeb = u => { if (u) urlWeb = String(u).replace(/\/$/, ''); };
export const urlPanel = (ruta = 'manual/entrar') => (urlWeb ? `${urlWeb}/${ruta}` : (WEB.DOJ_PANEL_URL || '').replace(/manual\/entrar$/, ruta));
