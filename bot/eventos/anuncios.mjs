// 📌・anuncios-internos ⇄ Panel web › Anuncios.
// Todo lo que se publica, edita o borra en el canal se refleja en la web; lo que un mando publica desde la web lo envía la cola (tipo «anuncio»).
import { Events, EmbedBuilder } from 'discord.js';
import { env, CANAL, ROL, FIRMA } from '../config.mjs';
import { webDiferida } from '../lib/web.mjs';

const CANAL_ANUNCIOS = () => CANAL['📌・anuncios-internos'];

function datos(m) {
  const e = m.embeds[0];
  const titulo = e?.title ?? null;
  const partes = [m.content, e?.description, ...(e?.fields ?? []).map(f => `**${f.name}**\n${f.value}`)].filter(Boolean);
  // Los anuncios publicados desde la web llevan el autor real en el pie del embed
  const autor = e?.author?.name || m.member?.displayName || m.author.username;
  return { msg_id: m.id, autor, avatar: e?.author?.iconURL || m.author.displayAvatarURL({ size: 64 }), titulo, contenido: partes.join('\n\n'),
    adjuntos: [...m.attachments.values()].map(a => a.url).concat(e?.image?.url ? [e.image.url] : []),
    fecha: m.createdAt.toISOString().replace('T', ' ').slice(0, 19) };
}
const vale = m => m.channelId === CANAL_ANUNCIOS() && m.guildId === env.GUILD_ID && !m.system && (m.content || m.embeds.length || m.attachments.size);

/** Publica en Discord un anuncio escrito en la web (lo llama la cola). */
export async function publicarAnuncio(client, d) {
  const c = await client.channels.fetch(CANAL_ANUNCIOS());
  const e = new EmbedBuilder().setColor(0xd4ac0d).setAuthor({ name: `${d.por}${d.rango ? ` · ${d.rango}` : ''}` }).setDescription(String(d.texto).slice(0, 4000))
    .setFooter({ text: `Publicado desde el panel web · ${FIRMA}` }).setTimestamp();
  if (d.titulo) e.setTitle(`📌 ${d.titulo}`.slice(0, 256));
  const mencion = d.mencion === 'everyone' ? '@everyone' : d.mencion === 'personal' && ROL['Personal DOJ'] ? `<@&${ROL['Personal DOJ']}>` : '';
  await c.send({ content: mencion || undefined, embeds: [e], allowedMentions: d.mencion === 'everyone' ? { parse: ['everyone'] } : { roles: mencion ? [ROL['Personal DOJ']] : [] } });
}

export function registrar(client, logBot) {
  const sync = async (m, editado = false) => { const r = await webDiferida('anuncio_sync', { ...datos(m), editado }); if (!r.ok) logBot(`Anuncios → web: ${r.error}`); };
  client.once(Events.ClientReady, async () => {
    const c = await client.channels.fetch(CANAL_ANUNCIOS()).catch(() => null);
    if (!c) return logBot('No encuentro 📌・anuncios-internos');
    const msgs = await c.messages.fetch({ limit: 50 }).catch(() => null);
    for (const m of [...(msgs?.values() ?? [])].reverse()) if (vale(m)) await sync(m);
  });
  client.on(Events.MessageCreate, m => { if (vale(m)) sync(m); });
  client.on(Events.MessageUpdate, async (a, m) => { if (m.partial) m = await m.fetch().catch(() => null); if (m && vale(m)) sync(m, true); });
  client.on(Events.MessageDelete, m => { if (m.channelId === CANAL_ANUNCIOS()) webDiferida('anuncio_borrar', { msg_id: m.id }); });
}
