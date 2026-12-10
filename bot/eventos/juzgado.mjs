// Juzgado: la agenda judicial y las sentencias se gestionan en el portal web y el bot las publica en Discord.
//  · Agenda   → mensaje en 📅・agenda-judicial + evento de Discord del servidor (se edita, cancela o cierra según el estado).
//  · Sentencia → mensaje en 📃・sentencias-públicas (+ línea en 📋・log-sentencias la primera vez).
// Si ya se publicó, se edita el MISMO mensaje/evento; sus ids se guardan en la web (acción «publicado»).
import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel, GuildScheduledEventStatus } from 'discord.js';
import { CANAL, FIRMA, env } from '../config.mjs';
import { webDiferida } from '../lib/web.mjs';

const CANAL_AGENDA = '📅・agenda-judicial', CANAL_SENTENCIAS = '📃・sentencias-públicas', CANAL_LOG = '📋・log-sentencias';
const DURACION_MS = 2 * 3600e3;   // los eventos de Discord externos necesitan hora de fin: 2 h
const COLOR_AGENDA = { programada: 0xd4ac0d, aplazada: 0xe67e22, celebrada: 0x2ecc71, cancelada: 0x95a5a6 };
const ICONO_AGENDA = { juicio: '⚖️', vista: '📋', lectura: '📜', declaracion: '🗣️', apelacion: '🔁', otro: '📅' };
const COLOR_FALLO = { condenatoria: 0xe74c3c, absolutoria: 0x2ecc71, parcial: 0xe67e22, sobreseimiento: 0x95a5a6, otro: 0x3498db };
const corta = (t, n) => { t = String(t ?? '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

const botones = (...b) => {
  const lista = b.filter(x => x?.[0]).map(([url, txt]) => new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel(txt));
  return lista.length ? [new ActionRowBuilder().addComponents(...lista)] : [];
};

// Lo que el bot acaba de publicar: si llegan varios cambios del mismo elemento en la misma tanda (o antes de que la
// web guarde los ids), se edita lo ya publicado en vez de duplicarlo.
const publicados = new Map();   // 'agenda:3' → { msg, evento }
function recordar(tipo, x) {
  const p = publicados.get(`${tipo}:${x.id}`);
  if (p) { x.discord_msg_id ||= p.msg; if (tipo === 'agenda' && p.evento !== undefined && !x.discord_evento_id) x.discord_evento_id = p.evento; }
  return (msg, evento) => publicados.set(`${tipo}:${x.id}`, { msg, evento });
}

/** Envía o edita el mensaje guardado (si lo borraron en Discord, envía uno nuevo). Devuelve el mensaje. */
async function enviarOEditar(client, canalNombre, msgId, contenido) {
  const c = await client.channels.fetch(CANAL[canalNombre]).catch(() => null);
  if (!c) throw new Error(`No encuentro el canal ${canalNombre}`);
  const ya = msgId ? await c.messages.fetch(msgId).catch(() => null) : null;
  return ya ? ya.edit(contenido) : c.send({ ...contenido, allowedMentions: { parse: [] } });
}

// ── Agenda ────────────────────────────────────────────────────────────────────
function textoAgenda(a) {
  const quien = [['Juez', a.juez], ['Fiscal', a.fiscal], ['Defensa', a.defensa]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ');
  return [a.lugar && `Sala: ${a.lugar}`, a.expediente && `Expediente: ${a.expediente}`, quien, a.cargos && `Cargos: ${a.cargos}`].filter(Boolean).join('\n');
}

/** Mantiene el evento de Discord al día. Devuelve el id del evento vigente (o null). */
async function sincronizarEvento(guild, a, logBot) {
  let ev = a.discord_evento_id ? await guild.scheduledEvents.fetch(a.discord_evento_id).catch(() => null) : null;
  const vivo = ev && [GuildScheduledEventStatus.Scheduled, GuildScheduledEventStatus.Active].includes(ev.status);
  const inicio = a.ts ? new Date(a.ts * 1000) : null;
  try {
    if (a.estado === 'cancelada') {
      if (vivo) await (ev.status === GuildScheduledEventStatus.Scheduled ? ev.setStatus(GuildScheduledEventStatus.Canceled) : ev.setStatus(GuildScheduledEventStatus.Completed));
      return null;
    }
    if (a.estado === 'celebrada') {
      if (vivo) await (ev.status === GuildScheduledEventStatus.Active ? ev.setStatus(GuildScheduledEventStatus.Completed) : ev.delete());
      return null;
    }
    // Programada o aplazada: solo si la fecha aún no ha pasado (Discord no admite eventos en el pasado)
    if (!inicio || inicio.getTime() < Date.now() + 60e3) return vivo ? ev.id : null;
    const datos = {
      name: corta(`${ICONO_AGENDA[a.tipo] ?? '📅'} ${a.tipo_txt}${a.acusado ? ` · ${a.acusado}` : ''}${a.estado === 'aplazada' ? ' (aplazado)' : ''}`, 100),
      scheduledStartTime: inicio, scheduledEndTime: new Date(inicio.getTime() + DURACION_MS),
      entityMetadata: { location: corta(a.lugar || 'Juzgado', 100) },
      description: corta(textoAgenda(a) + (a.notas ? `\n${a.notas}` : ''), 1000) || undefined,
    };
    if (vivo && ev.status === GuildScheduledEventStatus.Scheduled) { await ev.edit({ ...datos, reason: 'Agenda judicial (portal web)' }); return ev.id; }
    if (vivo) return ev.id;   // ya empezó: no se toca
    ev = await guild.scheduledEvents.create({ ...datos, privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
      entityType: GuildScheduledEventEntityType.External, reason: 'Agenda judicial (portal web)' });
    return ev.id;
  } catch (e) {
    await logBot?.(`Agenda judicial #${a.id}: no he podido crear/actualizar el evento de Discord (${e.message}). ¿Tiene el bot el permiso «Gestionar eventos»?`);
    return vivo ? ev.id : null;
  }
}

export async function publicarAgenda(client, a, logBot) {
  if (!a || ['solicitada', 'rechazada'].includes(a.estado)) return;   // las solicitudes no se publican
  const guardar = recordar('agenda', a);
  const guild = await client.guilds.fetch(env.GUILD_ID);
  const eventoId = await sincronizarEvento(guild, a, logBot);
  const cancelada = a.estado === 'cancelada';
  const e = new EmbedBuilder().setColor(COLOR_AGENDA[a.estado] ?? 0xd4ac0d)
    .setTitle(corta(`${cancelada ? '❌ CANCELADO · ' : a.estado === 'aplazada' ? '⏸️ APLAZADO · ' : a.estado === 'celebrada' ? '✅ ' : ''}${ICONO_AGENDA[a.tipo] ?? '📅'} ${a.tipo_txt}${a.acusado ? ` · ${a.acusado}` : ''}`, 256))
    .setDescription(corta(`🗓️ **<t:${a.ts}:F>** (<t:${a.ts}:R>)\n` + [a.lugar && `🏛️ ${a.lugar}`, a.expediente && `📁 Expediente **${a.expediente}**`].filter(Boolean).join(' · ')
      + (a.cargos ? `\n\n**Cargos / motivo**\n${a.cargos}` : ''), 4000))
    .setFooter({ text: `${a.estado_txt} · ${FIRMA}` }).setTimestamp();
  for (const [k, n] of [['juez', 'Juez'], ['fiscal', 'Fiscal'], ['defensa', 'Defensa']]) if (a[k]) e.addFields({ name: n, value: corta(a[k], 1024), inline: true });
  if (a.notas) e.addFields({ name: 'Notas', value: corta(a.notas, 1024) });
  const msg = await enviarOEditar(client, CANAL_AGENDA, a.discord_msg_id, {
    embeds: [e], components: botones([eventoId && `https://discord.com/events/${guild.id}/${eventoId}`, 'Evento'], [a.enlace, 'Ver en el portal']),
  });
  guardar(msg.id, eventoId ?? null);
  if (msg.id !== a.discord_msg_id || (eventoId ?? null) !== (a.discord_evento_id ?? null))
    await webDiferida('publicado', { tabla: 'agenda', id: a.id, msg_id: msg.id, evento_id: eventoId ?? '' });
}

// ── Sentencias ────────────────────────────────────────────────────────────────
export async function publicarSentencia(client, s) {
  if (!s) return;
  const guardar = recordar('sentencia', s);
  const anulada = s.estado === 'anulada';
  const e = new EmbedBuilder().setColor(anulada ? 0x95a5a6 : COLOR_FALLO[s.fallo] ?? 0x3498db)
    .setTitle(corta(`${anulada ? '🚫 ANULADA · ' : ''}⚖️ Sentencia nº ${s.id} · ${s.acusado}`, 256))
    .setDescription(corta(s.resumen || '', 4000) || null)
    .addFields(
      { name: 'Fallo', value: s.fallo_txt, inline: true },
      { name: 'Tribunal', value: corta(s.tribunal, 1024), inline: true },
      { name: 'Juez', value: corta(s.juez, 1024), inline: true },
      { name: 'Fecha', value: s.ts ? `<t:${s.ts}:D>` : s.fecha, inline: true },
      ...(s.expediente ? [{ name: 'Expediente', value: corta(s.expediente, 1024), inline: true }] : []),
      ...(s.delitos ? [{ name: 'Delitos', value: corta(s.delitos, 1024) }] : []),
      ...(s.penas ? [{ name: 'Penas', value: corta(s.penas, 1024) }] : []),
      ...(s.estado === 'recurrida' && s.recurso ? [{ name: '🔁 Recurrida', value: corta(s.recurso.split('\n').slice(-3).join('\n'), 1024) }] : []),
    )
    .setFooter({ text: `${s.estado_txt} · ${FIRMA}` }).setTimestamp();
  const nueva = !s.discord_msg_id;
  const msg = await enviarOEditar(client, CANAL_SENTENCIAS, s.discord_msg_id, { embeds: [e], components: botones([s.enlace, 'Ver en el portal']) });
  guardar(msg.id);
  if (msg.id !== s.discord_msg_id) await webDiferida('publicado', { tabla: 'sentencia', id: s.id, msg_id: msg.id });
  if (nueva) {
    const log = await client.channels.fetch(CANAL[CANAL_LOG]).catch(() => null);
    await log?.send({ content: `⚖️ Sentencia **nº ${s.id}** (${s.fallo_txt}) · ${s.acusado} · ${s.juez} · ${msg.url}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

// ── Citaciones ────────────────────────────────────────────────────────────────
const CANAL_CITACIONES = '📢・citaciones';
const COLOR_CITACION = { emitida: 0xd4ac0d, comparecio: 0x2ecc71, no_comparecio: 0xe74c3c, anulada: 0x95a5a6 };

export async function publicarCitacion(client, c) {
  if (!c) return;
  const guardar = recordar('citacion', c);
  const nueva = !c.discord_msg_id;
  const pref = { anulada: '🚫 ANULADA · ', comparecio: '✅ ', no_comparecio: '❌ ' }[c.estado] ?? '';
  const e = new EmbedBuilder().setColor(COLOR_CITACION[c.estado] ?? 0xd4ac0d)
    .setTitle(corta(`${pref}📢 Citación judicial nº ${c.id}`, 256))
    .setDescription(corta(`Se cita a **${c.citado}**${c.discord_id ? ` (<@${c.discord_id}>)` : ''} en calidad de **${c.calidad_txt.toLowerCase()}**.\n\n`
      + `🗓️ **<t:${c.ts}:F>** (<t:${c.ts}:R>)` + (c.lugar ? `\n🏛️ ${c.lugar}` : '') + (c.motivo ? `\n\n${c.motivo}` : ''), 4000))
    .setFooter({ text: `${c.estado_txt} · ${FIRMA}` }).setTimestamp();
  if (c.estado === 'emitida') e.addFields({ name: 'Importante', value: 'La incomparecencia sin causa justificada puede tener consecuencias legales.' });
  const contenido = { embeds: [e], components: botones([c.enlace, 'Ver en el portal']) };
  // Primera publicación: mención al citado (el mensaje lo avisa) y MD
  if (nueva && c.discord_id) { contenido.content = `<@${c.discord_id}>`; contenido.allowedMentions = { users: [c.discord_id] }; }
  const cn = await client.channels.fetch(CANAL[CANAL_CITACIONES]).catch(() => null);
  if (!cn) throw new Error(`No encuentro el canal ${CANAL_CITACIONES}`);
  const ya = c.discord_msg_id ? await cn.messages.fetch(c.discord_msg_id).catch(() => null) : null;
  const msg = ya ? await ya.edit({ embeds: contenido.embeds, components: contenido.components }) : await cn.send({ allowedMentions: { parse: [] }, ...contenido });
  guardar(msg.id);
  if (msg.id !== c.discord_msg_id) await webDiferida('publicado', { tabla: 'citacion', id: c.id, msg_id: msg.id });
  if (nueva && c.discord_id && c.estado === 'emitida') {
    const u = await client.users.fetch(c.discord_id).catch(() => null);
    await u?.send({ embeds: [EmbedBuilder.from(e).setTitle(`📢 Tienes una citación judicial (nº ${c.id})`)], components: botones([msg.url, 'Ver en Discord']) }).catch(() => {});
  }
}

// bot.mjs registra todo lo que hay en eventos/: este módulo no escucha eventos propios, lo usa cola.mjs.
export function registrar() {}
