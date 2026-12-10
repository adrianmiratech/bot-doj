// Tickets: menú en 🎫・abrir-ticket → formulario → canal privado en 🎫 TICKETS.
// Los tipos y quién los atiende se configuran en el panel web (Panel de mando › Tickets).
// Al cerrar, la conversación se guarda en la web y queda un registro en 📋・log-tickets.
import { Events, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits as PF, MessageFlags } from 'discord.js';
import { env, FIRMA } from '../config.mjs';
import { web, webDiferida, completarPendiente, alEntregar } from '../lib/web.mjs';

const N_CATEGORIA = '🎫 TICKETS', N_PANEL = '🎫・abrir-ticket', N_LOG = '📋・log-tickets';
const CAT_ATENCION = '🧾 ATENCIÓN CIUDADANA', CAT_LOGS = '📋 LOGS';
const VER = [PF.ViewChannel, PF.SendMessages, PF.ReadMessageHistory, PF.AttachFiles, PF.EmbedLinks, PF.AddReactions];

// Canales de solicitudes: no se escribe en ellos, se pulsa el botón y se abre un ticket de ese tipo
const CANALES_SOLICITUD = {
  '📨・solicitudes-generales': 'general', '🧑‍💼・solicitar-abogado': 'abogado', '🗂️・denuncias': 'denuncia',
  '🧹・cancelación-antecedentes': 'antecedentes', '🪪・licencias-y-permisos': 'licencias', '📝・quejas-y-reclamaciones': 'queja',
};
let cfg = null, version = null, ids = {}, clientRef = null, logRef = null;

async function cargarConfig() {
  const r = await web('ticket_config');
  if (!r.ok) throw new Error(`No pude leer los tipos de ticket de la web: ${r.error}`);
  cfg = r.config; version = r.version;
}
/** Id del ticket para la web: el número real, o una referencia a su alta si sigue en el buzón (abierto sin web). */
const idTicket = t => String(t).startsWith('pend-') ? { $ref: String(t).slice(5) } : Number(t);

// Cuando la web vuelve y registra un ticket abierto sin conexión: número definitivo en el canal y aviso
alEntregar('ticket_abrir', async (resp, meta) => {
  const canal = meta.canal_id ? await clientRef?.channels.fetch(meta.canal_id).catch(() => null) : null;
  if (!canal) return;
  if (!resp.ok) return canal.send(`⚠️ El panel web no ha aceptado este ticket: ${resp.error}. Sigue abierto en Discord, pero no consta en el panel.`);
  const num = String(resp.id).padStart(4, '0');
  await webDiferida('ticket_canal', { id: resp.id, canal_id: canal.id });
  await canal.setTopic((canal.topic || '').replace(/ticket:pend-[\w-]+/, `ticket:${resp.id}`)).catch(() => {});
  await canal.setName(canal.name.replace(/^ticket-p[0-9a-f]{4}/i, `ticket-${num}`)).catch(() => {});
  await canal.send(`✅ El panel web ha vuelto: este ticket queda registrado como **#${num}**.`);
});
const rolPorNombre = (guild, n) => guild.roles.cache.find(r => r.name === n);
const tipo = clave => cfg?.tipos.find(t => t.clave === clave);
const pie = e => e.setFooter({ text: FIRMA }).setTimestamp();

/** ¿Puede atender este ticket? (roles del tipo, roles «siempre» o administrador) */
function esStaff(m, clave) {
  if (m.permissions.has(PF.Administrator)) return true;
  const nombres = [...(cfg?.siempre ?? []), ...(tipo(clave)?.roles ?? [])];
  return m.roles.cache.some(r => nombres.includes(r.name));
}
const datosCanal = c => Object.fromEntries((c?.topic || '').split('|').map(x => x.split(':')).filter(x => x.length === 2));

async function asegurarCanales(guild) {
  await guild.roles.fetch();
  const canales = await guild.channels.fetch();
  const porNombre = (n, t) => canales.find(c => c && c.name === n && (t === undefined || c.type === t));
  const siempre = (cfg?.siempre ?? []).map(n => rolPorNombre(guild, n)).filter(Boolean);
  // Categoría privada para los tickets
  let cat = porNombre(N_CATEGORIA, ChannelType.GuildCategory);
  if (!cat) cat = await guild.channels.create({ name: N_CATEGORIA, type: ChannelType.GuildCategory, permissionOverwrites: [
    { id: guild.id, deny: [PF.ViewChannel] }, { id: clientRef.user.id, allow: [...VER, PF.ManageChannels, PF.ManageMessages] },
    ...siempre.map(r => ({ id: r.id, allow: VER }))] });
  // Canal público con el menú (solo lectura)
  let panel = porNombre(N_PANEL, ChannelType.GuildText);
  if (!panel) panel = await guild.channels.create({ name: N_PANEL, type: ChannelType.GuildText, parent: porNombre(CAT_ATENCION, ChannelType.GuildCategory)?.id,
    topic: 'Abre aquí un ticket para hablar en privado con el Departamento de Justicia.',
    permissionOverwrites: [{ id: guild.id, allow: [PF.ViewChannel, PF.ReadMessageHistory], deny: [PF.SendMessages, PF.AddReactions] },
      { id: clientRef.user.id, allow: [...VER, PF.ManageMessages] }, ...siempre.map(r => ({ id: r.id, allow: VER }))] });
  // Log (hereda los permisos de la categoría de logs)
  let log = porNombre(N_LOG, ChannelType.GuildText);
  if (!log) {
    const catLogs = porNombre(CAT_LOGS, ChannelType.GuildCategory);
    log = await guild.channels.create({ name: N_LOG, type: ChannelType.GuildText, parent: catLogs?.id });
    if (catLogs) await log.lockPermissions().catch(() => {});
    for (const r of siempre) await log.permissionOverwrites.edit(r.id, { ViewChannel: true, ReadMessageHistory: true }).catch(() => {});
  }
  ids = { cat: cat.id, panel: panel.id, log: log.id };
}

/** Deja los canales de solicitudes en solo lectura (salvo staff) con un botón para abrir el ticket. */
async function prepararSolicitudes(guild) {
  const canales = await guild.channels.fetch();
  const siempre = new Set((cfg?.siempre ?? []).map(n => rolPorNombre(guild, n)?.id).filter(Boolean));
  for (const [nombre, clave] of Object.entries(CANALES_SOLICITUD)) {
    const c = canales.find(x => x?.name === nombre && x.type === ChannelType.GuildText);
    const t = tipo(clave);
    if (!c || !t) continue;
    // Nadie escribe salvo el bot y el staff
    await c.permissionOverwrites.edit(guild.id, { SendMessages: false, SendMessagesInThreads: false, CreatePublicThreads: false, AddReactions: false }).catch(() => {});
    for (const ow of c.permissionOverwrites.cache.values())
      if (ow.id !== guild.id && ow.id !== clientRef.user.id && !siempre.has(ow.id) && ow.allow.has(PF.SendMessages))
        await c.permissionOverwrites.edit(ow.id, { SendMessages: false }).catch(() => {});
    await c.permissionOverwrites.edit(clientRef.user.id, { ViewChannel: true, SendMessages: true, EmbedLinks: true }).catch(() => {});
    const contenido = {
      embeds: [pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle(`${t.emoji} ${t.nombre}`)
        .setDescription(`${t.descripcion ? `${t.descripcion}.

` : ''}En este canal no se escribe: pulsa **Abrir solicitud**, rellena el formulario y se abrirá un canal privado con el personal que la tramita.`))],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`tk:abrir:${clave}`).setLabel('Abrir solicitud').setEmoji('📨').setStyle(ButtonStyle.Success))],
    };
    const msgs = await c.messages.fetch({ limit: 30 }).catch(() => null);
    const ya = msgs?.find(m => m.author.id === clientRef.user.id && m.components?.[0]?.components?.[0]?.customId?.startsWith('tk:abrir:'));
    if (ya) await ya.edit(contenido).catch(() => {}); else await c.send(contenido).catch(e => logRef(`No pude publicar en ${nombre}: ${e.message}`));
  }
}
const modalTicket = t => new ModalBuilder().setCustomId(`tk:form:${t.clave}`).setTitle(`${t.nombre}`.slice(0, 45)).addComponents(
  new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('asunto').setLabel('Asunto').setStyle(TextInputStyle.Short).setMinLength(3).setMaxLength(100).setRequired(true)),
  new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('descripcion').setLabel('Cuéntanos lo que necesitas').setStyle(TextInputStyle.Paragraph).setMaxLength(1800).setRequired(true)));

function mensajePanel() {
  const e = pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle('🎫 Atención al ciudadano · Tickets')
    .setDescription('¿Necesitas hablar en privado con el Departamento de Justicia?\nElige el motivo en el menú y rellena el formulario: se abrirá un canal privado entre tú y el personal que lo lleva.\n\n'
      + cfg.tipos.map(t => `${t.emoji} **${t.nombre}**${t.descripcion ? ` — ${t.descripcion}` : ''}`).join('\n')
      + `\n\nPuedes tener como mucho **${cfg.max_abiertos}** ticket(s) abierto(s) a la vez.`));
  const menu = new StringSelectMenuBuilder().setCustomId('tk:sel').setPlaceholder('Elige el motivo del ticket…')
    .addOptions(cfg.tipos.slice(0, 25).map(t => ({ label: t.nombre.slice(0, 100), value: t.clave, description: (t.descripcion || '').slice(0, 100) || undefined, emoji: t.emoji || undefined })));
  return { embeds: [e], components: [new ActionRowBuilder().addComponents(menu)] };
}
async function publicarPanel() {
  const c = await clientRef.channels.fetch(ids.panel).catch(() => null);
  if (!c) return;
  const msgs = await c.messages.fetch({ limit: 30 }).catch(() => null);
  const ya = msgs?.find(m => m.author.id === clientRef.user.id && m.components?.[0]?.components?.[0]?.customId === 'tk:sel');
  if (ya) await ya.edit(mensajePanel()); else await c.send(mensajePanel());
}

/** Prepara canales, menú y solicitudes. Si la web no responde, la cola lo reintenta al volver la conexión. */
let arrancando = false;
async function arrancarTickets() {
  if (arrancando) return; arrancando = true;
  try {
    await cargarConfig();
    const g = await clientRef.guilds.fetch(env.GUILD_ID);
    await asegurarCanales(g);
    await publicarPanel();
    await prepararSolicitudes(g);
    console.log('Tickets preparados');
  } catch (e) { cfg = null; logRef?.(`Tickets al arrancar: ${e.message || e}`); }
  finally { arrancando = false; }
}

/** La llama la cola cada 10 s: si los tipos han cambiado en la web, actualiza el menú. */
export async function comprobarVersionTickets(v) {
  if (!cfg) return arrancarTickets();   // no se pudo arrancar antes (web caída): se reintenta
  if (!v || v === version) return;
  try { await cargarConfig(); await publicarPanel(); await prepararSolicitudes(await clientRef.guilds.fetch(env.GUILD_ID)); console.log('Menú de tickets actualizado'); }
  catch (e) { logRef?.(`Tickets: ${e.message}`); }
}

async function transcribir(canal) {
  const todos = []; let antes;
  for (let i = 0; i < 20; i++) {
    const lote = await canal.messages.fetch({ limit: 100, before: antes }); if (!lote.size) break;
    todos.push(...lote.values()); antes = lote.last().id; if (lote.size < 100) break;
  }
  const d = datosCanal(canal);
  return todos.reverse().map(m => ({
    autor: m.author.tag, nombre: m.member?.displayName ?? m.author.username, bot: m.author.bot,
    staff: !m.author.bot && m.author.id !== d.user && !!m.member && esStaff(m.member, d.tipo),
    fecha: m.createdAt.toISOString().replace('T', ' ').slice(0, 19), texto: m.content,
    embeds: m.embeds.map(e => [e.title, e.description, ...(e.fields ?? []).map(f => `${f.name}: ${f.value}`)].filter(Boolean).join('\n')).filter(Boolean),
    adjuntos: [...m.attachments.values()].map(a => a.url),
  }));
}

export function registrar(client, logBot) {
  clientRef = client; logRef = logBot;
  client.once(Events.ClientReady, () => arrancarTickets());

  client.on(Events.InteractionCreate, async i => {
    if (!i.customId?.startsWith('tk:') || i.guildId !== env.GUILD_ID) return;
    try {
      if (!cfg) await cargarConfig();
      // 1) Elige tipo → formulario
      if (i.isStringSelectMenu() && i.customId === 'tk:sel') {
        const t = tipo(i.values[0]);
        if (!t) return i.reply({ content: '❌ Ese tipo de ticket ya no existe.', flags: MessageFlags.Ephemeral });
        await i.showModal(modalTicket(t));
        await i.message.edit(mensajePanel()).catch(() => {}); // deja el menú sin selección
        return;
      }
      if (i.isButton() && i.customId.startsWith('tk:abrir:')) {
        const t = tipo(i.customId.slice(9));
        if (!t) return i.reply({ content: '❌ Este tipo de solicitud ya no existe. Usa el menú de 🎫・abrir-ticket.', flags: MessageFlags.Ephemeral });
        return i.showModal(modalTicket(t));
      }
      // 2) Formulario enviado → canal privado
      if (i.isModalSubmit() && i.customId.startsWith('tk:form:')) {
        const t = tipo(i.customId.slice(8));
        if (!t) return i.reply({ content: '❌ Ese tipo de ticket ya no existe.', flags: MessageFlags.Ephemeral });
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        const asunto = i.fields.getTextInputValue('asunto').trim(), desc = i.fields.getTextInputValue('descripcion').trim();
        // Si la web no responde, el ticket se abre igual con número provisional y se registra al volver
        const r = await webDiferida('ticket_abrir', { discord_id: i.user.id, usuario: i.user.username, tipo: t.clave, asunto, descripcion: desc });
        if (!r.ok) return i.editReply(`❌ ${r.error}`);
        if (r.diferido) r.id = `pend-${r.idem}`;
        const roles = [...new Set([...(cfg.siempre ?? []), ...t.roles])].map(n => rolPorNombre(i.guild, n)).filter(Boolean);
        const num = r.diferido ? `P${r.idem.slice(0, 4)}` : String(r.id).padStart(4, '0');
        const canal = await i.guild.channels.create({
          name: `ticket-${num}-${i.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 90), type: ChannelType.GuildText, parent: ids.cat,
          topic: `ticket:${r.id}|tipo:${t.clave}|user:${i.user.id}`,
          permissionOverwrites: [{ id: i.guild.id, deny: [PF.ViewChannel] }, { id: i.user.id, allow: VER },
            { id: client.user.id, allow: [...VER, PF.ManageChannels, PF.ManageMessages] }, ...roles.map(x => ({ id: x.id, allow: VER }))],
        });
        if (r.diferido) completarPendiente(r.idem, { canal_id: canal.id });
        else await webDiferida('ticket_canal', { id: r.id, canal_id: canal.id });
        const atienden = t.roles.map(n => rolPorNombre(i.guild, n)).filter(Boolean);
        await canal.send({
          content: `${i.user} ${atienden.map(x => `${x}`).join(' ')}`,
          embeds: [pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle(`🎫 Ticket #${num} · ${t.emoji} ${t.nombre}`).setDescription(cfg.bienvenida)
            .addFields({ name: 'Asunto', value: asunto }, { name: 'Descripción', value: desc.slice(0, 1024) }, { name: 'Abierto por', value: `${i.user} \`${i.user.tag}\``, inline: true },
              ...(r.diferido ? [{ name: '⏳ Número provisional', value: 'El panel web no responde ahora mismo. El ticket funciona con normalidad y se registrará con su número definitivo en cuanto vuelva.' }] : [])))],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('tk:reclamar').setLabel('Atender').setEmoji('🙋').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('tk:cerrar').setLabel('Cerrar ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger))],
          allowedMentions: { users: [i.user.id], roles: atienden.map(x => x.id) },
        });
        const log = await client.channels.fetch(ids.log).catch(() => null);
        await log?.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`🎫 Ticket **#${num}** abierto por ${i.user} · ${t.emoji} ${t.nombre} · ${canal}\n**Asunto:** ${asunto}`).setTimestamp()], allowedMentions: { parse: [] } });
        return i.editReply(`✅ Ticket creado: ${canal}`);
      }
      const d = datosCanal(i.channel);
      if (!d.ticket) return i.reply({ content: '❌ Esto solo funciona dentro de un ticket.', flags: MessageFlags.Ephemeral });
      // 3) Atender (reclamar)
      if (i.isButton() && i.customId === 'tk:reclamar') {
        if (!esStaff(i.member, d.tipo) || i.user.id === d.user) return i.reply({ content: '❌ Solo el personal que lleva este tipo de ticket puede atenderlo.', flags: MessageFlags.Ephemeral });
        await webDiferida('ticket_reclamar', { id: idTicket(d.ticket), por: i.user.tag });
        const fila = ActionRowBuilder.from(i.message.components[0]);
        fila.components[0].setDisabled(true).setLabel(`Atiende ${i.member.displayName}`.slice(0, 80));
        await i.update({ components: [fila] });
        return i.channel.send({ embeds: [new EmbedBuilder().setColor(0x3498db).setDescription(`🙋 ${i.user} se encarga de este ticket.`)] });
      }
      // 4) Cerrar → pide motivo
      if (i.isButton() && i.customId === 'tk:cerrar') {
        if (!esStaff(i.member, d.tipo) && i.user.id !== d.user) return i.reply({ content: '❌ No puedes cerrar este ticket.', flags: MessageFlags.Ephemeral });
        return i.showModal(new ModalBuilder().setCustomId('tk:cerrarm').setTitle('Cerrar ticket').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('motivo').setLabel('Motivo o resolución (opcional)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500))));
      }
      if (i.isModalSubmit() && i.customId === 'tk:cerrarm') {
        const motivo = i.fields.getTextInputValue('motivo')?.trim() || '';
        await i.reply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription(`🔒 ${i.user} cierra el ticket. Guardando la conversación…`)] });
        const tr = await transcribir(i.channel);
        const r = await webDiferida('ticket_cerrar', { id: idTicket(d.ticket), por: i.user.tag, motivo, transcripcion: tr });
        const num = String(d.ticket).startsWith('pend-') ? `P${d.ticket.slice(5, 9)}` : String(d.ticket).padStart(4, '0'), t = tipo(d.tipo);
        const e = new EmbedBuilder().setColor(0xe74c3c).setTitle(`🔒 Ticket #${num} cerrado`)
          .setDescription(`${t ? `${t.emoji} ${t.nombre}` : d.tipo} · abierto por <@${d.user}> · cerrado por ${i.user}\n${tr.length} mensajes` + (motivo ? `\n**Motivo:** ${motivo}` : '') + (!r.ok ? `\n⚠️ No se pudo guardar en la web: ${r.error}` : r.diferido ? '\n⏳ La web no responde: la conversación queda guardada en el bot y se subirá al panel en cuanto vuelva.' : '')).setTimestamp();
        const botones = r.ok && r.enlace ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(r.enlace).setLabel('Ver conversación'))] : [];
        const log = await client.channels.fetch(ids.log).catch(() => null);
        await log?.send({ embeds: [e], components: botones, allowedMentions: { parse: [] } });
        const u = await client.users.fetch(d.user).catch(() => null);
        await u?.send({ embeds: [pie(new EmbedBuilder().setColor(0x95a5a6).setTitle(`🔒 Tu ticket #${num} se ha cerrado`).setDescription((motivo ? `**Resolución:** ${motivo}\n\n` : '') + 'Si necesitas algo más, abre un ticket nuevo.'))] }).catch(() => {});
        if (!r.ok) return i.channel.send('⚠️ No he podido guardar la conversación en la web, así que **no borro el canal**. Revisa 📋・log-bot y vuelve a cerrarlo.');
        await i.channel.send('Este canal se borra en 5 segundos.');
        setTimeout(() => i.channel.delete(`Ticket #${num} cerrado por ${i.user.tag}`).catch(e2 => logBot(`No pude borrar el ticket #${num}: ${e2.message}`)), 5000);
      }
    } catch (e) {
      await logBot(`Tickets (${i.user?.tag}): ${e.stack || e}`);
      if (i.isRepliable() && !i.replied) await (i.deferred ? i.editReply('❌ Ha ocurrido un error.') : i.reply({ content: '❌ Ha ocurrido un error.', flags: MessageFlags.Ephemeral })).catch(() => {});
    }
  });
}

/** Para /ticket añadir|quitar */
export { datosCanal, esStaff, cargarConfig };
