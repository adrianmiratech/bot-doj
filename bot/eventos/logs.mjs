// Canales de log: mensajes, roles, canales, voz, moderación, invitaciones y servidor.
// Casi todo sale del registro de auditoría (así se sabe QUIÉN lo hizo).
import { Events, EmbedBuilder, AuditLogEvent, ChannelType } from 'discord.js';
import { env, CANAL } from '../config.mjs';

const LOGS = new Set(Object.entries(CANAL).filter(([n]) => n.includes('log-')).map(([, id]) => id));
const corta = (t, n = 1000) => { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1) + '…' : t || '—'; };
const ts = d => `<t:${Math.floor((d?.getTime?.() ?? Date.now()) / 1000)}:R>`;

export function registrar(client, logBot) {
  const enviar = async (canal, e) => {
    const c = await client.channels.fetch(CANAL[canal]).catch(() => null);
    await c?.send({ embeds: [e.setTimestamp()], allowedMentions: { parse: [] } }).catch(e2 => logBot(`Log ${canal}: ${e2.message}`));
  };
  const esNuestro = g => g?.id === env.GUILD_ID;

  /* ---------- Mensajes ---------- */
  client.on(Events.MessageDelete, async m => {
    if (!esNuestro(m.guild) || LOGS.has(m.channelId) || m.author?.bot) return;
    const e = new EmbedBuilder().setColor(0xe74c3c).setTitle('🗑️ Mensaje borrado')
      .addFields({ name: 'Autor', value: m.author ? `${m.author} \`${m.author.tag}\`` : 'Desconocido (no estaba en caché)', inline: true },
        { name: 'Canal', value: `<#${m.channelId}>`, inline: true },
        { name: 'Contenido', value: corta(m.content || (m.partial ? '(no estaba en caché)' : '(sin texto)')) });
    if (m.attachments?.size) e.addFields({ name: 'Adjuntos', value: corta(m.attachments.map(a => a.name).join(', ')) });
    // Si lo borró otra persona sale en la auditoría
    const a = await m.guild.fetchAuditLogs({ type: AuditLogEvent.MessageDelete, limit: 5 }).catch(() => null);
    const ent = a?.entries.find(x => x.target?.id === m.author?.id && x.extra?.channel?.id === m.channelId && Date.now() - x.createdTimestamp < 10000);
    if (ent) e.addFields({ name: 'Borrado por', value: `${ent.executor} \`${ent.executor.tag}\`` });
    await enviar('📋・log-mensajes', e);
  });
  client.on(Events.MessageBulkDelete, async (msgs, canal) => {
    if (!esNuestro(canal.guild) || LOGS.has(canal.id)) return;
    const txt = [...msgs.values()].reverse().map(m => `**${m.author?.tag ?? '?'}:** ${corta(m.content, 120)}`).join('\n');
    await enviar('📋・log-mensajes', new EmbedBuilder().setColor(0xc0392b).setTitle(`🧹 ${msgs.size} mensajes borrados de golpe`).setDescription(`Canal: ${canal}\n\n${corta(txt, 3800)}`));
  });
  client.on(Events.MessageUpdate, async (antes, ahora) => {
    if (!esNuestro(ahora.guild) || LOGS.has(ahora.channelId) || ahora.author?.bot) return;
    if (antes.partial || antes.content === ahora.content) return; // sin el texto anterior, o solo cambió un embed
    await enviar('📋・log-mensajes', new EmbedBuilder().setColor(0xf39c12).setTitle('✏️ Mensaje editado').setURL(ahora.url)
      .addFields({ name: 'Autor', value: `${ahora.author} \`${ahora.author.tag}\``, inline: true }, { name: 'Canal', value: `<#${ahora.channelId}>`, inline: true },
        { name: 'Antes', value: corta(antes.content) }, { name: 'Después', value: corta(ahora.content) }));
  });

  /* ---------- Voz ---------- */
  client.on(Events.VoiceStateUpdate, async (a, b) => {
    if (!esNuestro(b.guild) || b.member?.user.bot) return;
    const u = b.member ? `${b.member} \`${b.member.user.tag}\`` : `<@${b.id}>`;
    let e;
    if (!a.channelId && b.channelId) e = new EmbedBuilder().setColor(0x2ecc71).setDescription(`🔊 ${u} entra en <#${b.channelId}>`);
    else if (a.channelId && !b.channelId) e = new EmbedBuilder().setColor(0xe74c3c).setDescription(`🔇 ${u} sale de <#${a.channelId}>`);
    else if (a.channelId !== b.channelId) e = new EmbedBuilder().setColor(0x3498db).setDescription(`🔀 ${u} pasa de <#${a.channelId}> a <#${b.channelId}>`);
    else if (a.serverMute !== b.serverMute || a.serverDeaf !== b.serverDeaf)
      e = new EmbedBuilder().setColor(0x95a5a6).setDescription(`🎙️ ${u} en <#${b.channelId}>: ${b.serverMute ? 'silenciado' : 'sin silenciar'} · ${b.serverDeaf ? 'ensordecido' : 'oye'} por el servidor`);
    if (e) await enviar('📋・log-voz', e);
  });

  /* ---------- Invitaciones (y con cuál entra cada uno) ---------- */
  const usos = new Map();
  const cargarInvites = async g => { const inv = await g.invites.fetch().catch(() => null); if (inv) usos.set(g.id, new Map(inv.map(i => [i.code, i.uses]))); };
  client.once(Events.ClientReady, async () => { const g = await client.guilds.fetch(env.GUILD_ID); await cargarInvites(g); });
  client.on(Events.InviteCreate, async inv => {
    if (!esNuestro(inv.guild)) return;
    usos.get(inv.guild.id)?.set(inv.code, inv.uses ?? 0);
    await enviar('📋・log-invitaciones', new EmbedBuilder().setColor(0x2ecc71).setTitle('🔗 Invitación creada')
      .addFields({ name: 'Código', value: `\`${inv.code}\``, inline: true }, { name: 'Por', value: inv.inviter ? `${inv.inviter} \`${inv.inviter.tag}\`` : '—', inline: true },
        { name: 'Canal', value: inv.channel ? `${inv.channel}` : '—', inline: true },
        { name: 'Caduca', value: inv.expiresAt ? ts(inv.expiresAt) : 'Nunca', inline: true }, { name: 'Usos máx.', value: String(inv.maxUses || '∞'), inline: true }));
  });
  client.on(Events.InviteDelete, async inv => {
    if (!esNuestro(inv.guild)) return;
    usos.get(inv.guild.id)?.delete(inv.code);
    await enviar('📋・log-invitaciones', new EmbedBuilder().setColor(0xe74c3c).setDescription(`🔗 Invitación \`${inv.code}\` eliminada o caducada`));
  });
  client.on(Events.GuildMemberAdd, async m => {
    if (!esNuestro(m.guild)) return;
    const antes = usos.get(m.guild.id) ?? new Map();
    const inv = await m.guild.invites.fetch().catch(() => null);
    if (!inv) return;
    const usada = inv.find(i => (i.uses ?? 0) > (antes.get(i.code) ?? 0));
    usos.set(m.guild.id, new Map(inv.map(i => [i.code, i.uses])));
    await enviar('📋・log-invitaciones', new EmbedBuilder().setColor(0x3498db).setDescription(usada
      ? `📥 ${m} \`${m.user.tag}\` entra con \`${usada.code}\`${usada.inviter ? ` de ${usada.inviter} \`${usada.inviter.tag}\`` : ''} (${usada.uses} usos)`
      : `📥 ${m} \`${m.user.tag}\` entra (invitación personalizada, de un solo uso o desde el descubrimiento)`));
  });

  /* ---------- Registro de auditoría: roles, canales, moderación, servidor ---------- */
  const tipoCanal = t => ({ [ChannelType.GuildText]: 'texto', [ChannelType.GuildVoice]: 'voz', [ChannelType.GuildCategory]: 'categoría', [ChannelType.GuildAnnouncement]: 'anuncios', [ChannelType.GuildStageVoice]: 'escenario', [ChannelType.GuildForum]: 'foro' }[t] ?? 'canal');
  const cambios = ent => corta((ent.changes || []).filter(c => !['permission_overwrites', 'icon_hash', 'id', 'type'].includes(c.key))
    .map(c => `**${c.key}:** ${corta(JSON.stringify(c.old ?? '—'), 150)} → ${corta(JSON.stringify(c.new ?? '—'), 150)}`).join('\n') || 'Permisos u otros detalles', 1500);

  client.on(Events.GuildAuditLogEntryCreate, async (ent, guild) => {
    if (!esNuestro(guild)) return;
    const quien = ent.executorId ? `<@${ent.executorId}>` : '—';
    const obj = ent.targetId ? `<@${ent.targetId}>` : '—';
    const A = AuditLogEvent;
    const motivo = ent.reason ? `\n**Motivo:** ${corta(ent.reason, 500)}` : '';
    switch (ent.action) {
      // Roles de miembros
      case A.MemberRoleUpdate: {
        const dados = ent.changes.find(c => c.key === '$add')?.new ?? [], quitados = ent.changes.find(c => c.key === '$remove')?.new ?? [];
        return enviar('📋・log-roles', new EmbedBuilder().setColor(0x9b59b6).setTitle('🎭 Roles de miembro')
          .setDescription(`${obj} · por ${quien}${motivo}` + (dados.length ? `\n➕ ${dados.map(r => `<@&${r.id}>`).join(' ')}` : '') + (quitados.length ? `\n➖ ${quitados.map(r => `<@&${r.id}>`).join(' ')}` : '')));
      }
      case A.RoleCreate: return enviar('📋・log-roles', new EmbedBuilder().setColor(0x2ecc71).setTitle('🆕 Rol creado').setDescription(`<@&${ent.targetId}> por ${quien}`));
      case A.RoleDelete: return enviar('📋・log-roles', new EmbedBuilder().setColor(0xe74c3c).setTitle('🗑️ Rol borrado').setDescription(`**${ent.changes.find(c => c.key === 'name')?.old ?? ent.targetId}** por ${quien}`));
      case A.RoleUpdate: return enviar('📋・log-roles', new EmbedBuilder().setColor(0xf39c12).setTitle('✏️ Rol editado').setDescription(`<@&${ent.targetId}> por ${quien}\n${cambios(ent)}`));
      // Canales
      case A.ChannelCreate: return enviar('📋・log-canales', new EmbedBuilder().setColor(0x2ecc71).setTitle('🆕 Canal creado').setDescription(`<#${ent.targetId}> (${tipoCanal(ent.target?.type)}) por ${quien}`));
      case A.ChannelDelete: return enviar('📋・log-canales', new EmbedBuilder().setColor(0xe74c3c).setTitle('🗑️ Canal borrado').setDescription(`**#${ent.changes.find(c => c.key === 'name')?.old ?? ent.targetId}** por ${quien}`));
      case A.ChannelUpdate: return enviar('📋・log-canales', new EmbedBuilder().setColor(0xf39c12).setTitle('✏️ Canal editado').setDescription(`<#${ent.targetId}> por ${quien}\n${cambios(ent)}`));
      case A.ChannelOverwriteCreate: case A.ChannelOverwriteUpdate: case A.ChannelOverwriteDelete:
        return enviar('📋・log-canales', new EmbedBuilder().setColor(0xf39c12).setTitle('🔐 Permisos de canal cambiados').setDescription(`<#${ent.targetId}> por ${quien}`));
      // Moderación
      case A.MemberKick: return enviar('📋・log-moderación', new EmbedBuilder().setColor(0xe67e22).setTitle('👢 Expulsado del servidor').setDescription(`${obj} (${ent.target?.tag ?? ent.targetId}) por ${quien}${motivo}`));
      case A.MemberBanAdd: return enviar('📋・log-moderación', new EmbedBuilder().setColor(0x992d22).setTitle('🔨 Baneado').setDescription(`${obj} (${ent.target?.tag ?? ent.targetId}) por ${quien}${motivo}`));
      case A.MemberBanRemove: return enviar('📋・log-moderación', new EmbedBuilder().setColor(0x2ecc71).setTitle('♻️ Ban retirado').setDescription(`${obj} por ${quien}${motivo}`));
      case A.MemberPrune: return enviar('📋・log-moderación', new EmbedBuilder().setColor(0xe67e22).setTitle('🧹 Limpieza de miembros').setDescription(`Por ${quien}${motivo}`));
      case A.MemberUpdate: {
        const to = ent.changes.find(c => c.key === 'communication_disabled_until'), nick = ent.changes.find(c => c.key === 'nick');
        if (to) return enviar('📋・log-moderación', new EmbedBuilder().setColor(to.new ? 0xe67e22 : 0x2ecc71).setTitle(to.new ? '⏳ Aislamiento' : '✅ Aislamiento retirado')
          .setDescription(`${obj} por ${quien}${to.new ? ` hasta ${ts(new Date(to.new))}` : ''}${motivo}`));
        if (nick) return enviar('📋・log-miembros', new EmbedBuilder().setColor(0x3498db).setTitle('🏷️ Apodo cambiado').setDescription(`${obj}: ${nick.old ?? '—'} → ${nick.new ?? '—'} · por ${quien}`));
        if (ent.changes.some(c => c.key === 'mute' || c.key === 'deaf')) return enviar('📋・log-moderación', new EmbedBuilder().setColor(0x95a5a6).setTitle('🎙️ Silencio de servidor').setDescription(`${obj} por ${quien}\n${cambios(ent)}`));
        return;
      }
      case A.MemberDisconnect: return enviar('📋・log-voz', new EmbedBuilder().setColor(0xe67e22).setDescription(`⛔ ${quien} ha desconectado a alguien de voz`));
      case A.MemberMove: return enviar('📋・log-voz', new EmbedBuilder().setColor(0x3498db).setDescription(`🔀 ${quien} ha movido a alguien de canal de voz`));
      case A.AutoModerationBlockMessage: return enviar('📋・log-moderación', new EmbedBuilder().setColor(0xe67e22).setTitle('🛡️ AutoMod bloqueó un mensaje').setDescription(`${obj}${motivo}`));
      // Servidor
      case A.GuildUpdate: return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xf39c12).setTitle('⚙️ Ajustes del servidor').setDescription(`Por ${quien}\n${cambios(ent)}`));
      case A.EmojiCreate: return enviar('📋・log-servidor', new EmbedBuilder().setColor(0x2ecc71).setDescription(`😀 Emoji creado <:${ent.changes.find(c => c.key === 'name')?.new}:${ent.targetId}> por ${quien}`));
      case A.EmojiDelete: return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xe74c3c).setDescription(`😶 Emoji borrado **${ent.changes.find(c => c.key === 'name')?.old}** por ${quien}`));
      case A.EmojiUpdate: return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xf39c12).setDescription(`😀 Emoji editado por ${quien}\n${cambios(ent)}`));
      case A.WebhookCreate: case A.WebhookDelete: case A.WebhookUpdate:
        return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xf39c12).setDescription(`🪝 Webhook ${ent.action === A.WebhookCreate ? 'creado' : ent.action === A.WebhookDelete ? 'borrado' : 'editado'} por ${quien}`));
      case A.BotAdd: return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xe67e22).setTitle('🤖 Bot añadido').setDescription(`${obj} por ${quien}`));
      case A.IntegrationCreate: case A.IntegrationDelete:
        return enviar('📋・log-servidor', new EmbedBuilder().setColor(0xf39c12).setDescription(`🔌 Integración ${ent.action === A.IntegrationCreate ? 'añadida' : 'quitada'} por ${quien}`));
    }
  });
}
