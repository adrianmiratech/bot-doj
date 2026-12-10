// /ascender y /degradar: cambia el cargo de un miembro dentro de su departamento.
import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { ROL, DEPARTAMENTOS } from '../config.mjs';
import { CARGOS, cargosDe, cargosPermitidos, departamentoDe, ponerCargos, enviarLog, pie, esMando } from './personal.mjs';
import { webDiferida } from './web.mjs';

export function crear(sube) {
  const nombre = sube ? 'ascender' : 'degradar';
  const data = new SlashCommandBuilder()
    .setName(nombre)
    .setDescription(sube ? 'Asciende a un miembro a un cargo superior de su departamento' : 'Baja a un miembro a un cargo inferior de su departamento')
    .setDMPermission(false)
    .addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true))
    .addStringOption(o => o.setName('cargo').setDescription('Nuevo cargo').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('motivo').setDescription('Motivo (queda en el log)').setRequired(true).setMaxLength(500));

  /** Cargos posibles para `miembro` según quien ejecuta `yo`. */
  const opciones = (yo, miembro) => cargosDe(miembro).flatMap(actual => {
    const { clave, idx } = CARGOS.find(x => x.cargo === actual);
    const perm = cargosPermitidos(yo, clave);
    if (!perm.includes(actual)) return []; // solo sobre gente que puede gestionar
    return DEPARTAMENTOS[clave].cargos.filter((c, j) => (sube ? j < idx : j > idx) && perm.includes(c)).map(c => ({ c, actual }));
  });

  async function autocomplete(i) {
    const id = i.options.get('usuario')?.value;
    const m = id ? await i.guild.members.fetch(id).catch(() => null) : null;
    const t = (i.options.getFocused() || '').toLowerCase();
    const lista = m ? opciones(i.member, m) : [];
    await i.respond(lista.filter(x => x.c.toLowerCase().includes(t)).slice(0, 25).map(x => ({ name: `${x.c} (ahora ${x.actual})`, value: x.c })));
  }

  async function execute(i) {
    const usuario = i.options.getUser('usuario', true);
    const cargo = i.options.getString('cargo', true);
    const motivo = i.options.getString('motivo', true);
    const error = t => i.reply({ content: `❌ ${t}`, flags: MessageFlags.Ephemeral });
    const miembro = await i.guild.members.fetch(usuario.id).catch(() => null);
    if (!miembro) return error('Ese usuario no está en el servidor.');
    if (!cargosDe(miembro).length) return error(`${miembro} no tiene ningún cargo del DOJ. Usa **/contratar**.`);
    const op = opciones(i.member, miembro).find(x => x.c === cargo);
    if (!op) return error(`No puedes ${nombre} a ${miembro} a **${cargo}**. Elige un cargo de la lista (solo salen los que tienes permiso para dar).`);
    const clave = departamentoDe(cargo), d = DEPARTAMENTOS[clave];
    if (miembro.roles.highest.position >= i.member.roles.highest.position && !i.member.permissions.has('Administrator'))
      return error('No puedes cambiar el cargo de alguien con un rol igual o superior al tuyo.');

    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const otros = cargosDe(miembro).filter(c => c !== op.actual);
    let res;
    try { res = await ponerCargos(miembro, [...otros, cargo], `${sube ? 'Ascendido' : 'Degradado'} por ${i.user.tag}: ${motivo}`); }
    catch (e) { return i.editReply(`❌ No he podido cambiar los roles: ${e.message}`); }
    const w = await webDiferida('rango', { discord_id: miembro.id, rango: cargo, mando: esMando(clave, cargo), por: i.user.tag, motivo });
    const txtWeb = !w.ok ? `❌ ${w.error}` : w.diferido ? '⏳ La web no responde: el rango se actualizará en cuanto vuelva' : w.cambio ? '✅ Rango actualizado en el panel' : `— ${w.motivo || 'Sin cambios'}`;

    const color = sube ? 0x3498db : 0xe67e22, icono = sube ? '⬆️' : '⬇️';
    await enviarLog(i.client, '📋・log-personal', pie(new EmbedBuilder().setColor(color).setTitle(`${icono} ${sube ? 'Ascenso' : 'Degradación'}`).setThumbnail(usuario.displayAvatarURL())
      .addFields(
        { name: 'Miembro', value: `${miembro} \`${usuario.tag}\``, inline: true },
        { name: 'Departamento', value: `${d.emoji} ${d.nombre}`, inline: true },
        { name: 'Cambio', value: `${op.actual} → **${cargo}**`, inline: true },
        { name: 'Por', value: `${i.user} \`${i.user.tag}\``, inline: true },
        { name: 'Panel web', value: txtWeb, inline: true },
        { name: 'Motivo', value: motivo },
      )));
    await enviarLog(i.client, '📈・ascensos-y-bajas', new EmbedBuilder().setColor(color).setDescription(`${icono} ${miembro}: ${op.actual} → **${cargo}** (${d.emoji} ${d.nombre}).`).setTimestamp());
    const md = await miembro.send({ embeds: [pie(new EmbedBuilder().setColor(color).setTitle(sube ? '⬆️ Has sido ascendido' : '⬇️ Cambio de cargo')
      .setDescription(`Tu cargo en **${d.nombre}** pasa de **${op.actual}** a **${cargo}**.\n**Motivo:** ${motivo}`))] }).then(() => true).catch(() => false);
    await i.editReply(`✅ ${miembro}: ${op.actual} → **${cargo}**.\n🌐 Panel: ${txtWeb}${md ? '' : '\nℹ️ Tiene los MD cerrados.'}`);
  }
  return { data, autocomplete, execute };
}
