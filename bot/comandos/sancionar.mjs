// /sancionar: registra una sanción en el panel (Sanciones) y la publica en ⚠️・sanciones-personal.
import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { cargosDe, cargosPermitidos, departamentoDe, ponerCargos, esAdmin, esDireccion } from '../lib/personal.mjs';
import { webDiferida } from '../lib/web.mjs';
import { embedSancion, publicarSancion } from '../lib/sanciones.mjs';

export const TIPOS = { advertencia: 'Advertencia verbal', apercibimiento: 'Apercibimiento por escrito', suspension: 'Suspensión de empleo', expulsion: 'Expulsión del DOJ' };

export const data = new SlashCommandBuilder()
  .setName('sancionar')
  .setDescription('Sanciona a un miembro del DOJ (queda registrado en el panel y en el canal de sanciones)')
  .setDMPermission(false)
  .addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true))
  .addStringOption(o => o.setName('tipo').setDescription('Tipo de sanción').setRequired(true)
    .addChoices(...Object.entries(TIPOS).map(([value, name]) => ({ name, value }))))
  .addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(true).setMaxLength(1000))
  .addIntegerOption(o => o.setName('dias').setDescription('Días de suspensión (solo suspensión, por defecto 7)').setMinValue(1).setMaxValue(365));

export async function execute(i) {
  const usuario = i.options.getUser('usuario', true);
  const tipo = i.options.getString('tipo', true);
  const motivo = i.options.getString('motivo', true);
  const dias = i.options.getInteger('dias') ?? 7;
  const error = t => i.reply({ content: `❌ ${t}`, flags: MessageFlags.Ephemeral });
  const miembro = await i.guild.members.fetch(usuario.id).catch(() => null);
  if (!miembro) return error('Ese usuario no está en el servidor.');
  if (miembro.id === i.user.id) return error('No puedes sancionarte a ti mismo.');
  const cargos = cargosDe(miembro);
  if (!cargos.length) return error(`${miembro} no tiene ningún cargo del DOJ.`);
  const puede = esAdmin(i.member) || esDireccion(i.member) || cargos.every(c => cargosPermitidos(i.member, departamentoDe(c)).includes(c));
  if (!puede) return error('Solo la dirección o el jefe de su departamento pueden sancionarle.');
  if (tipo === 'expulsion' && !esAdmin(i.member) && !esDireccion(i.member)) return error('La expulsión solo la puede poner la dirección.');

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const w = await webDiferida('sancion', { discord_id: miembro.id, usuario: usuario.username, nombre: miembro.displayName, tipo, motivo, dias, por: i.user.tag });
  if (!w.ok) return i.editReply(`❌ La web no ha guardado la sanción: ${w.error}. No se ha aplicado nada.`);

  if (w.diferido) {   // la web no responde: se aplica ya en Discord y se registra en la web cuando vuelva
    w.id = 'pendiente';
    if (tipo === 'suspension') w.hasta = new Date(Date.now() + Math.max(1, Math.min(365, dias || 7)) * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  }
  let extra = w.diferido ? '\n⏳ La web no responde: la sanción se registrará en el panel en cuanto vuelva.' : '';
  if (tipo === 'expulsion') {
    try { await ponerCargos(miembro, [], `Expulsión por ${i.user.tag}: ${motivo}`, { quitarTodoDOJ: true, extraDar: ['Ciudadano'] }); extra = '\nRoles del DOJ retirados.'; }
    catch (e) { extra = `\n⚠️ No he podido quitarle los roles: ${e.message}`; }
  }
  const sancion = { id: w.id, tipo, tipo_txt: TIPOS[tipo], motivo, por: i.user.tag, hasta: w.hasta, nombre: miembro.displayName, discord_id: miembro.id, estado: 'activa' };
  const md = await publicarSancion(i.client, sancion, { miembro, porUsuario: i.user, anteriores: w.anteriores, conCuenta: w.con_cuenta });
  await i.editReply(`✅ Sanción ${w.diferido ? '(pendiente de la web)' : `#${w.id}`} registrada: **${TIPOS[tipo]}** a ${miembro}.` + (w.anteriores ? `\nℹ️ Tiene ${w.anteriores} sanción(es) anterior(es).` : '') + extra + (md ? '' : '\nℹ️ Tiene los MD cerrados.'));
}
