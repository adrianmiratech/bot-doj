// Discord → panel web: si a alguien le cambian el cargo a mano en Discord, o sale del servidor,
// se actualiza su cuenta del panel (rango / suspensión). Nunca se borra nada.
import { Events, EmbedBuilder } from 'discord.js';
import { env } from '../config.mjs';
import { cargosDeRoles, enviarLog, pie } from '../lib/personal.mjs';
import { webDiferida } from '../lib/web.mjs';

export function registrar(client, logBot) {
  // Caché completa de miembros para saber qué roles tenía cada uno antes del cambio
  client.once(Events.ClientReady, async () => {
    const g = await client.guilds.fetch(env.GUILD_ID);
    await g.members.fetch().catch(e => logBot(`No pude cargar los miembros: ${e.message}`));
  });

  client.on(Events.GuildMemberUpdate, async (antes, ahora) => {
    if (antes.partial || ahora.guild.id !== env.GUILD_ID) return;
    const a = cargosDeRoles(antes.roles.cache), b = cargosDeRoles(ahora.roles.cache);
    if (a.join('|') === b.join('|')) return;
    // Quién lo hizo (registro de auditoría), para el historial de la web
    let por = 'Discord';
    await new Promise(r => setTimeout(r, 1500)); // la auditoría tarda un poco en aparecer
    const audit = await ahora.guild.fetchAuditLogs({ type: 25, limit: 3 }).catch(() => null); // MemberRoleUpdate
    const ent = audit?.entries.find(e => e.target?.id === ahora.id && Date.now() - e.createdTimestamp < 15000);
    if (ent?.executor) { if (ent.executor.id === client.user.id) return; por = `${ent.executor.tag} (Discord)`; }
    const r = await webDiferida('sync_discord', { discord_id: ahora.id, usuario: ahora.user.username, antes: a, ahora: b, por });
    if (!r.ok) return logBot(`Sincronización con la web (${ahora.user.tag}): ${r.error}`);
    if (r.diferido) return;   // se aplicará cuando vuelva la web
    if (r.cambio) await enviarLog(client, '📋・log-personal', pie(new EmbedBuilder().setColor(0x9b59b6).setTitle('🔄 Panel web actualizado desde Discord')
      .setDescription(`${ahora} · cargos: ${a.join(', ') || '—'} → ${b.join(', ') || '—'}\nPor: ${por}\n\n${r.cambios.map(c => `• ${c}`).join('\n')}`)));
  });

  client.on(Events.GuildMemberRemove, async miembro => {
    if (miembro.guild.id !== env.GUILD_ID || !miembro.roles?.cache) return;
    const cargos = cargosDeRoles(miembro.roles.cache);
    if (!cargos.length) return;
    const r = await webDiferida('baja', { discord_id: miembro.id, motivo: `Ha salido del servidor de Discord (era ${cargos.join(', ')})`, por: 'Discord' });
    await enviarLog(client, '📋・log-personal', pie(new EmbedBuilder().setColor(0xe74c3c).setTitle('🚪 Miembro del DOJ sale del servidor')
      .setDescription(`\`${miembro.user.tag}\` (<@${miembro.id}>) era **${cargos.join(', ')}**.\nPanel web: ${!r.ok ? `❌ ${r.error}` : r.diferido ? '⏳ pendiente (la web no responde)' : r.cambio ? '🔒 cuenta suspendida (no se borra)' : '— sin cuenta activa'}`)));
  });
}
