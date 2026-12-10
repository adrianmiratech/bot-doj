// Oposiciones: menú en 🎓・oposiciones-doj → formulario → la solicitud llega a Panel › Oposiciones
// y a 📝・rrhh-contrataciones. Los cambios de estado que se hacen en la web se avisan por MD.
import { Events, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { CANAL, ROL, DEPARTAMENTOS } from '../config.mjs';
import { webDiferida, alEntregar, urlPanel } from '../lib/web.mjs';
import { enviarLog, pie } from '../lib/personal.mjs';

const CANAL_OPOS = '🎓・oposiciones-doj', CANAL_RRHH = '📝・rrhh-contrataciones';
const deps = () => Object.entries(DEPARTAMENTOS).filter(([, d]) => d.oposiciones);
const PREGUNTAS = [
  ['nombre_ic', 'Nombre y apellidos de tu personaje', TextInputStyle.Short, true, 3, 60],
  ['experiencia', 'Experiencia previa (rol y, si quieres, real)', TextInputStyle.Paragraph, true, 20, 1000],
  ['motivo', '¿Por qué quieres entrar en este departamento?', TextInputStyle.Paragraph, true, 30, 1000],
  ['disponibilidad', 'Disponibilidad (días y horas)', TextInputStyle.Short, true, 3, 200],
  ['conocimientos', 'Conocimientos del Código Penal / procedimientos', TextInputStyle.Paragraph, false, 0, 1000],
];
const COLOR = { pendiente: 0x95a5a6, revision: 0x3498db, examen: 0xf1c40f, examen_hecho: 0xf39c12, apto: 0x2ecc71, no_apto: 0xe74c3c, contratando: 0x2ecc71, contratado: 0x27ae60, rechazada: 0xe74c3c };

function mensajePanel() {
  const e = pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle('🎓 Presenta tu solicitud de oposición')
    .setDescription('Elige en el menú el departamento al que te presentas y rellena el formulario.\n\n'
      + '1️⃣ La dirección revisa tu solicitud.\n2️⃣ Si pasas el corte, te asignamos el **examen de acceso** en el panel del DOJ (te llega el acceso por MD).\n'
      + '3️⃣ Con el examen aprobado, entrevista y contratación.\n\nTe avisaremos por **MD** de cada paso: ábrelos para este servidor.'));
  const menu = new StringSelectMenuBuilder().setCustomId('opos:sel').setPlaceholder('Elige departamento…')
    .addOptions(deps().map(([k, d]) => ({ label: d.nombre, value: k, emoji: d.emoji })));
  return { embeds: [e], components: [new ActionRowBuilder().addComponents(menu)] };
}

/** Deja el menú publicado una sola vez (lo actualiza si ya existe). */
async function asegurarPanel(client, logBot) {
  const c = await client.channels.fetch(CANAL[CANAL_OPOS]).catch(() => null);
  if (!c) return logBot(`No encuentro ${CANAL_OPOS}`);
  const msgs = await c.messages.fetch({ limit: 50 }).catch(() => null);
  const ya = msgs?.find(m => m.author.id === client.user.id && m.components?.[0]?.components?.[0]?.customId === 'opos:sel');
  if (ya) await ya.edit(mensajePanel()).catch(() => {});
  else await c.send(mensajePanel()).catch(e => logBot(`No pude publicar el menú de oposiciones: ${e.message}`));
}

/** MD al aspirante cuando cambia su estado en el panel, y registro en 📝・rrhh-contrataciones. */
export async function avisarOposicion(client, guild, d) {
  const op = d.oposicion; if (!op) return;
  const dep = DEPARTAMENTOS[op.puesto];
  const textos = {
    revision: 'Tu solicitud está **en revisión** por la dirección.',
    examen: `Se te ha asignado el **examen de acceso**${op.examen ? ` «${op.examen}»` : ''}. Hazlo desde el panel del DOJ, apartado **Exámenes**.\n⏱️ Cuando empieces, el tiempo corre y no puedes salir de la pantalla.`,
    examen_hecho: 'Hemos recibido tu examen. Está **pendiente de corrección**.',
    apto: '✅ Has resultado **APTO**. La dirección se pondrá en contacto contigo para el siguiente paso.',
    no_apto: '❌ Esta vez no has superado el proceso. Podrás volver a presentarte más adelante.',
    rechazada: '❌ Tu solicitud ha sido **rechazada**.',
    pendiente: 'Tu solicitud vuelve a estar pendiente de revisión.',
  };
  const txt = textos[op.estado];
  if (txt) {
    const e = pie(new EmbedBuilder().setColor(COLOR[op.estado] ?? 0xd4ac0d).setTitle(`🎓 Oposición #${op.id} · ${op.estado_txt}`)
      .setDescription(`${dep ? `${dep.emoji} **${dep.nombre}**\n\n` : ''}${txt}` + (d.mensaje ? `\n\n**Mensaje de la dirección:** ${d.mensaje}` : '')));
    if (op.estado === 'examen') e.addFields({ name: 'Acceso al panel', value: d.pin
      ? `🌐 ${urlPanel()}\n👤 Usuario: \`${op.usuario || op.discord_nombre}\`\n🔑 PIN: ||\`${d.pin}\`||\nO usa «Entrar con Discord» si aparece.`
      : `🌐 ${urlPanel()}\nEntra con tu cuenta de siempre o con «Entrar con Discord».` });
    const u = await client.users.fetch(op.discord_id).catch(() => null);
    const ok = u ? await u.send({ embeds: [e] }).then(() => true).catch(() => false) : false;
    if (!ok && d.pin) await enviarLog(client, '💬・chat-dirección', new EmbedBuilder().setColor(0xe67e22).setTitle('⚠️ Acceso sin entregar')
      .setDescription(`<@${op.discord_id}> tiene los MD cerrados y no ha recibido su acceso para el examen. Que use «Entrar con Discord» o genérale un PIN en Panel › Miembros.`));
  }
  // Fuera de la oposición: quita el rol de aspirante
  const m = await guild.members.fetch(op.discord_id).catch(() => null);
  if (m && ['no_apto', 'rechazada'].includes(op.estado) && ROL['Aspirante DOJ']) await m.roles.remove(ROL['Aspirante DOJ'], 'Oposición cerrada').catch(() => {});
  await enviarLog(client, CANAL_RRHH, new EmbedBuilder().setColor(COLOR[op.estado] ?? 0x95a5a6)
    .setDescription(`🎓 Oposición **#${op.id}** de <@${op.discord_id}> (${op.nombre_ic}) → **${op.estado_txt}**` + (d.por ? ` · por ${d.por}` : '')).setTimestamp());
}

export function registrar(client, logBot) {
  // Oposición enviada sin web: cuando la web vuelve y la registra, se avisa en RRHH con su número y enlace
  alEntregar('oposicion_nueva', async (resp, meta) => {
    const c = await client.channels.fetch(CANAL[CANAL_RRHH]).catch(() => null);
    const txt = resp.ok ? `✅ La oposición de <@${meta.usuario}> (${meta.nombre_ic}) que llegó sin conexión ya está en el panel como **#${resp.id}**.`
      : `⚠️ La oposición de <@${meta.usuario}> (${meta.nombre_ic}) no se pudo registrar en el panel: ${resp.error}`;
    await c?.send({ content: txt, components: resp.enlace ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(resp.enlace).setLabel('Gestionar en el panel'))] : [], allowedMentions: { parse: [] } });
  });
  client.once(Events.ClientReady, () => asegurarPanel(client, logBot));

  client.on(Events.InteractionCreate, async i => {
    try {
      if (i.isStringSelectMenu() && i.customId === 'opos:sel') {
        const k = i.values[0], d = DEPARTAMENTOS[k];
        if (!d?.oposiciones) return i.reply({ content: '❌ Ese departamento no tiene oposiciones abiertas.', flags: MessageFlags.Ephemeral });
        const modal = new ModalBuilder().setCustomId(`opos:form:${k}`).setTitle(`Oposición · ${d.nombre}`.slice(0, 45));
        for (const [id, label, style, req, min, max] of PREGUNTAS)
          modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label.slice(0, 45)).setStyle(style)
            .setRequired(req).setMaxLength(max).setMinLength(min)));
        // Reinicia el menú para que se pueda volver a elegir lo mismo
        await i.showModal(modal);
        await i.message.edit(mensajePanel()).catch(() => {});
        return;
      }
      if (i.isModalSubmit() && i.customId.startsWith('opos:form:')) {
        const k = i.customId.split(':')[2], d = DEPARTAMENTOS[k];
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        const val = id => i.fields.getTextInputValue(id)?.trim() || '';
        const respuestas = Object.fromEntries(PREGUNTAS.slice(1).map(([id, label]) => [label, val(id) || '—']));
        const r = await webDiferida('oposicion_nueva', { discord_id: i.user.id, usuario: i.user.username, nombre_ic: val('nombre_ic'), puesto: k, respuestas },
          { nombre_ic: val('nombre_ic'), puesto: k, usuario: i.user.id });
        if (!r.ok) return i.editReply(`❌ ${r.error}`);
        if (r.diferido) r.id = 'pendiente';   // la web no responde: se registra al volver (ver alEntregar más abajo)
        const m = await i.guild.members.fetch(i.user.id).catch(() => null);
        if (m && ROL['Aspirante DOJ']) await m.roles.add(ROL['Aspirante DOJ'], `Oposición #${r.id}`).catch(() => {});
        const e = pie(new EmbedBuilder().setColor(0x3498db).setTitle(`🎓 Nueva oposición #${r.id} · ${d.emoji} ${d.nombre}`).setThumbnail(i.user.displayAvatarURL())
          .addFields({ name: 'Aspirante', value: `${i.user} \`${i.user.tag}\``, inline: true }, { name: 'Personaje', value: val('nombre_ic'), inline: true },
            ...Object.entries(respuestas).map(([name, value]) => ({ name: name.slice(0, 256), value: value.slice(0, 1024) }))));
        const c = await client.channels.fetch(CANAL[CANAL_RRHH]).catch(() => null);
        await c?.send({ embeds: [e], components: r.enlace ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(r.enlace).setLabel('Gestionar en el panel'))] : [], allowedMentions: { parse: [] } }).catch(() => {});
        return i.editReply(`✅ Solicitud **#${r.id}** enviada a ${d.emoji} **${d.nombre}**. Te avisaremos por MD de cada paso, así que tenlos abiertos para este servidor.`);
      }
    } catch (e) {
      await logBot(`Oposiciones (${i.user?.tag}): ${e.stack || e}`);
      if (i.isRepliable() && !i.replied) await (i.deferred ? i.editReply('❌ Ha ocurrido un error.') : i.reply({ content: '❌ Ha ocurrido un error.', flags: MessageFlags.Ephemeral })).catch(() => {});
    }
  });
}
