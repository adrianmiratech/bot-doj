// Al entrar alguien: mensaje en 👋・bienvenida, rol Ciudadano y log en 📋・log-miembros.
import { Events, EmbedBuilder } from 'discord.js';
import { ROL, CANAL, FIRMA } from '../config.mjs';

const canal = (client, nombre) => client.channels.fetch(CANAL[nombre]).catch(() => null);

async function darCiudadano(miembro) {
  if (!miembro.roles.cache.has(ROL['Ciudadano'])) await miembro.roles.add(ROL['Ciudadano'], 'Nuevo miembro');
}

export function registrar(client, logBot) {
  client.on(Events.GuildMemberAdd, async miembro => {
    const u = miembro.user;
    if (u.bot) return;

    // Si el servidor tiene la verificación de reglas activa, el rol se da al aceptarlas (ver GuildMemberUpdate)
    let rolOk = true;
    if (!miembro.pending) await darCiudadano(miembro).catch(e => { rolOk = false; logBot(`No pude dar Ciudadano a ${u.tag}: ${e.message}`); });

    const bienvenida = await canal(client, '👋・bienvenida');
    await bienvenida?.send({
      content: `${miembro}`,
      embeds: [new EmbedBuilder()
        .setColor(0xd4ac0d)
        .setTitle('⚖️ ¡Bienvenido al Departamento de Justicia!')
        .setDescription(`Hola ${miembro}, bienvenido a **DOJ | Siega Community**.\n\n` +
          `📜 Lee la <#${CANAL['📜・normativa']}> antes de nada.\n` +
          `🧾 Para trámites, ve a <#${CANAL['📨・solicitudes-generales']}>.\n` +
          `🎓 ¿Quieres trabajar en el DOJ? <#${CANAL['🎓・oposiciones-doj']}>.`)
        .setThumbnail(u.displayAvatarURL())
        .setFooter({ text: `Miembro nº ${miembro.guild.memberCount} · ${FIRMA}` })],
      allowedMentions: { users: [u.id] },
    }).catch(e => logBot(`No pude escribir en bienvenida: ${e.message}`));

    const creada = Math.floor(u.createdTimestamp / 1000);
    const log = await canal(client, '📋・log-miembros');
    await log?.send({ embeds: [new EmbedBuilder()
      .setColor(0x2ecc71).setTitle('📥 Miembro entra')
      .setThumbnail(u.displayAvatarURL())
      .addFields(
        { name: 'Usuario', value: `${miembro} \`${u.tag}\`\nID: \`${u.id}\`` },
        { name: 'Cuenta creada', value: `<t:${creada}:F> (<t:${creada}:R>)` },
        { name: 'Rol Ciudadano', value: miembro.pending ? '⏳ Al aceptar las normas' : rolOk ? '✅ Asignado' : '❌ Error' },
      ).setFooter({ text: `Miembros: ${miembro.guild.memberCount}` }).setTimestamp()],
      allowedMentions: { parse: [] } }).catch(() => {});
  });

  // Acepta la verificación de reglas → ahora sí, rol Ciudadano
  client.on(Events.GuildMemberUpdate, async (antes, ahora) => {
    if (antes.pending && !ahora.pending) await darCiudadano(ahora).catch(e => logBot(`No pude dar Ciudadano a ${ahora.user.tag}: ${e.message}`));
  });

  client.on(Events.GuildMemberRemove, async miembro => {
    const u = miembro.user;
    const roles = miembro.roles?.cache.filter(r => r.id !== miembro.guild.id).map(r => `<@&${r.id}>`).join(' ') || '—';
    const log = await canal(client, '📋・log-miembros');
    await log?.send({ embeds: [new EmbedBuilder()
      .setColor(0xe74c3c).setTitle('📤 Miembro sale')
      .setThumbnail(u.displayAvatarURL())
      .addFields({ name: 'Usuario', value: `\`${u.tag}\`\nID: \`${u.id}\`` }, { name: 'Roles que tenía', value: roles.slice(0, 1024) })
      .setFooter({ text: `Miembros: ${miembro.guild.memberCount}` }).setTimestamp()],
      allowedMentions: { parse: [] } }).catch(() => {});
  });
}
