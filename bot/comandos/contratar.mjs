import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { DEPARTAMENTOS } from '../config.mjs';
import { cargosPermitidos, cargosDe, departamentoDe, contratar } from '../lib/personal.mjs';

export const data = new SlashCommandBuilder()
  .setName('contratar')
  .setDescription('Contrata a un miembro en un departamento del DOJ y le asigna sus roles')
  .setDMPermission(false)
  .addUserOption(o => o.setName('usuario').setDescription('Persona a contratar').setRequired(true))
  .addStringOption(o => o.setName('departamento').setDescription('Departamento').setRequired(true)
    .addChoices(...Object.entries(DEPARTAMENTOS).map(([value, d]) => ({ name: `${d.emoji} ${d.nombre}`, value }))))
  .addStringOption(o => o.setName('cargo').setDescription('Cargo dentro del departamento').setRequired(true).setAutocomplete(true))
  .addStringOption(o => o.setName('nombre_ic').setDescription('Nombre del personaje (se pone como apodo)').setMaxLength(32))
  .addStringOption(o => o.setName('observaciones').setDescription('Notas para el log (opcional)').setMaxLength(500));

export async function autocomplete(i) {
  const clave = i.options.getString('departamento');
  const texto = (i.options.getFocused() || '').toLowerCase();
  const lista = clave ? cargosPermitidos(i.member, clave) : [];
  await i.respond(lista.filter(c => c.toLowerCase().includes(texto)).slice(0, 25).map(c => ({ name: c, value: c })));
}

export async function execute(i) {
  const clave = i.options.getString('departamento', true);
  const cargo = i.options.getString('cargo', true);
  const usuario = i.options.getUser('usuario', true);
  const d = DEPARTAMENTOS[clave];
  const error = t => i.reply({ content: `❌ ${t}`, flags: MessageFlags.Ephemeral });

  if (!d.cargos.includes(cargo)) return error(`**${cargo}** no es un cargo de ${d.nombre}. Elige uno de la lista.`);
  if (!cargosPermitidos(i.member, clave).includes(cargo)) return error(`No tienes permiso para contratar como **${cargo}** en ${d.nombre}.`);
  if (usuario.bot) return error('No se puede contratar a un bot.');
  const miembro = await i.guild.members.fetch(usuario.id).catch(() => null);
  if (!miembro) return error('Ese usuario no está en el servidor.');
  const yaEn = cargosDe(miembro).find(c => departamentoDe(c) === clave);
  if (yaEn) return error(`${miembro} ya es **${yaEn}** en ${d.nombre}. Para cambiarle el cargo usa **/ascender** o **/degradar**.`);

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const r = await contratar({ miembro, clave, cargo, nombreIC: i.options.getString('nombre_ic'), obs: i.options.getString('observaciones'), porTexto: i.user.tag, porUsuario: i.user });
  if (!r.ok) return i.editReply(`❌ ${r.error}`);

  let resp = `✅ ${usuario} contratado como **${cargo}** en **${d.nombre}**.\n🌐 Panel: ${r.textoPanel}`;
  if (!r.mdOk) resp += r.credenciales ? `\nℹ️ Tiene los MD cerrados. **Pásale tú estos datos en privado:**\n${r.credenciales}` : '\nℹ️ Tiene los MD cerrados: no le ha llegado el aviso privado.';
  if (r.avisoApodo) resp += `\n⚠️ ${r.avisoApodo}`;
  if (!r.logOk) resp += '\n⚠️ No he podido escribir en 📋・log-personal.';
  await i.editReply(resp);
}
