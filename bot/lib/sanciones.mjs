// Publicación de sanciones (desde /sancionar o desde el panel web).
import { EmbedBuilder } from 'discord.js';
import { enviarLog, pie } from './personal.mjs';

const COLOR = { advertencia: 0xf1c40f, apercibimiento: 0xe67e22, suspension: 0xe74c3c, expulsion: 0x992d22 };
const fecha = s => s ? `<t:${Math.floor(new Date(s.replace(' ', 'T')).getTime() / 1000)}:f>` : null;

export function embedSancion(s, { miembro, porUsuario, anteriores, conCuenta } = {}) {
  const e = pie(new EmbedBuilder().setColor(COLOR[s.tipo] ?? 0xe74c3c).setTitle(`⚠️ Sanción #${s.id} · ${s.tipo_txt}`)
    .addFields(
      { name: 'Sancionado', value: miembro ? `${miembro} \`${miembro.user.tag}\`` : (s.discord_id ? `<@${s.discord_id}> (${s.nombre})` : s.nombre), inline: true },
      { name: 'Por', value: porUsuario ? `${porUsuario} \`${porUsuario.tag}\`` : s.por, inline: true },
      { name: 'Motivo', value: String(s.motivo || '—').slice(0, 1000) },
    ));
  if (s.hasta) e.addFields({ name: 'Suspendido hasta', value: fecha(s.hasta), inline: true });
  if (s.tipo === 'suspension' || s.tipo === 'expulsion') e.addFields({ name: 'Panel web', value: conCuenta === false ? 'Sin cuenta' : '🔒 Acceso suspendido', inline: true });
  if (anteriores) e.addFields({ name: 'Sanciones anteriores', value: String(anteriores), inline: true });
  if (miembro) e.setThumbnail(miembro.user.displayAvatarURL());
  return e;
}

/** Publica en ⚠️・sanciones-personal y 📋・log-personal y avisa por MD. Devuelve si llegó el MD. */
export async function publicarSancion(client, s, opts = {}) {
  const e = embedSancion(s, opts);
  await enviarLog(client, '⚠️・sanciones-personal', e);
  await enviarLog(client, '📋・log-personal', e);
  const user = opts.miembro?.user ?? (s.discord_id ? await client.users.fetch(s.discord_id).catch(() => null) : null);
  if (!user) return false;
  const md = pie(new EmbedBuilder().setColor(COLOR[s.tipo] ?? 0xe74c3c).setTitle(`⚠️ Has recibido una sanción: ${s.tipo_txt}`)
    .setDescription(`**Motivo:** ${s.motivo}` + (s.hasta ? `\n**Hasta:** ${fecha(s.hasta)}. Durante la suspensión no tienes acceso al panel.` : '')
      + (s.tipo === 'expulsion' ? '\nQuedas fuera del Departamento de Justicia.' : '') + '\n\nSi no estás de acuerdo, habla con la dirección.'));
  return user.send({ embeds: [md] }).then(() => true).catch(() => false);
}

export async function publicarFinSancion(client, s, estado, por) {
  const e = pie(new EmbedBuilder().setColor(0x2ecc71).setTitle(`✅ Sanción #${s.id} ${estado}`)
    .setDescription(`${s.discord_id ? `<@${s.discord_id}>` : s.nombre} · ${s.tipo_txt}` + (estado === 'revocada' ? `\nRevocada por ${por}.` : '\nPlazo cumplido.')
      + (s.tipo === 'suspension' ? '\nRecupera el acceso al panel.' : '')));
  await enviarLog(client, '⚠️・sanciones-personal', e);
  const user = s.discord_id ? await client.users.fetch(s.discord_id).catch(() => null) : null;
  await user?.send({ embeds: [e] }).catch(() => {});
}
