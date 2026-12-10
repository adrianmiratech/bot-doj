// /despedir: quita todos los roles del DOJ, deja Ciudadano y suspende (no borra) su cuenta del panel.
import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { DEPARTAMENTOS } from '../config.mjs';
import { cargosDe, cargosPermitidos, departamentoDe, ponerCargos, enviarLog, pie, roles } from '../lib/personal.mjs';
import { webDiferida } from '../lib/web.mjs';

export const data = new SlashCommandBuilder()
  .setName('despedir')
  .setDescription('Da de baja a un miembro del DOJ: le quita sus roles y suspende su acceso al panel')
  .setDMPermission(false)
  .addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true))
  .addStringOption(o => o.setName('motivo').setDescription('Motivo (queda en el log)').setRequired(true).setMaxLength(500))
  .addStringOption(o => o.setName('tipo').setDescription('Tipo de baja').addChoices(
    { name: 'Despido', value: 'Despido' }, { name: 'Baja voluntaria', value: 'Baja voluntaria' }, { name: 'Inactividad', value: 'Inactividad' }));

export async function execute(i) {
  const usuario = i.options.getUser('usuario', true);
  const motivo = i.options.getString('motivo', true);
  const tipo = i.options.getString('tipo') || 'Despido';
  const error = t => i.reply({ content: `❌ ${t}`, flags: MessageFlags.Ephemeral });
  const miembro = await i.guild.members.fetch(usuario.id).catch(() => null);
  if (!miembro) return error('Ese usuario no está en el servidor.');
  const cargos = cargosDe(miembro);
  if (!cargos.length) return error(`${miembro} no tiene ningún cargo del DOJ.`);
  // Hay que poder gestionar TODOS sus cargos
  const sinPermiso = cargos.filter(c => !cargosPermitidos(i.member, departamentoDe(c)).includes(c));
  if (sinPermiso.length) return error(`No tienes permiso para dar de baja a alguien que es **${sinPermiso.join(', ')}**.`);
  if (miembro.id === i.user.id) return error('No puedes despedirte a ti mismo.');

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  let res;
  try { res = await ponerCargos(miembro, [], `${tipo} por ${i.user.tag}: ${motivo}`, { quitarTodoDOJ: true, extraDar: ['Ciudadano'] }); }
  catch (e) { return i.editReply(`❌ No he podido quitar los roles: ${e.message}`); }
  const w = await webDiferida('baja', { discord_id: miembro.id, motivo: `${tipo}: ${motivo}`, por: i.user.tag });
  const txtWeb = !w.ok ? `❌ ${w.error}` : w.diferido ? '⏳ La web no responde: se suspenderá la cuenta en cuanto vuelva' : w.cambio ? `🔒 Cuenta \`${w.usuario}\` suspendida (no se borra nada)` : '— No tenía cuenta activa';

  const deps = [...new Set(cargos.map(departamentoDe))].map(k => `${DEPARTAMENTOS[k].emoji} ${DEPARTAMENTOS[k].nombre}`).join(', ');
  await enviarLog(i.client, '📋・log-personal', pie(new EmbedBuilder().setColor(0xe74c3c).setTitle(`📤 ${tipo}`).setThumbnail(usuario.displayAvatarURL())
    .addFields(
      { name: 'Miembro', value: `${miembro} \`${usuario.tag}\`\nID: \`${usuario.id}\``, inline: true },
      { name: 'Cargo(s)', value: cargos.join(', '), inline: true },
      { name: 'Departamento(s)', value: deps, inline: true },
      { name: 'Por', value: `${i.user} \`${i.user.tag}\``, inline: true },
      { name: 'Panel web', value: txtWeb, inline: true },
      { name: 'Roles retirados', value: roles(res.quitados) },
      { name: 'Motivo', value: motivo },
    )));
  await enviarLog(i.client, '📈・ascensos-y-bajas', new EmbedBuilder().setColor(0xe74c3c).setDescription(`📤 ${miembro} deja el DOJ (${cargos.join(', ')}) · ${tipo}.`).setTimestamp());
  const md = await miembro.send({ embeds: [pie(new EmbedBuilder().setColor(0xe74c3c).setTitle('📤 Baja en el Departamento de Justicia')
    .setDescription(`Has sido dado de baja (**${tipo}**) como ${cargos.join(', ')}.\n**Motivo:** ${motivo}\n\nTu acceso al panel queda suspendido.`))] }).then(() => true).catch(() => false);
  await i.editReply(`✅ ${miembro} dado de baja (${tipo}).\n🌐 Panel: ${txtWeb}${md ? '' : '\nℹ️ Tiene los MD cerrados.'}`);
}
