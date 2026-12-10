// Lógica de personal compartida por /contratar, /ascender, /degradar, /despedir, /sancionar,
// la sincronización con la web y las contrataciones pedidas desde el panel.
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { ROL, CANAL, FIRMA, DEPARTAMENTOS, ROLES_A_QUITAR, SIN_PANEL } from '../config.mjs';
import { webDiferida, alEntregar, urlPanel } from './web.mjs';

export const esAdmin = m => m.permissions.has(PermissionFlagsBits.Administrator) || ['Administración DOJ', 'Encargado DOJ'].some(n => ROL[n] && m.roles.cache.has(ROL[n]));
export const esDireccion = m => m.roles.cache.has(ROL['Dirección DOJ']);

/** Todos los cargos de todos los departamentos, con su departamento. */
export const CARGOS = Object.entries(DEPARTAMENTOS).flatMap(([clave, d]) => d.cargos.map((c, idx) => ({ cargo: c, clave, idx })));
export const departamentoDe = cargo => CARGOS.find(x => x.cargo === cargo)?.clave ?? null;

/** Cargos (nombres) que tiene un miembro, a partir de una colección de IDs de rol. */
export const cargosDeRoles = ids => CARGOS.filter(x => ROL[x.cargo] && ids.has(ROL[x.cargo])).map(x => x.cargo);
export const cargosDe = m => cargosDeRoles(m.roles.cache);

/** Roles (nombres) que corresponden a un cargo: el cargo, los del departamento y Personal DOJ si procede. */
export function rolesDeCargo(cargo) {
  const clave = departamentoDe(cargo); if (!clave) return [];
  const d = DEPARTAMENTOS[clave]; const exc = d.excepciones?.[cargo] || {};
  return [cargo, ...(exc.roles ?? d.roles), ...((exc.staff ?? d.staff) ? ['Personal DOJ'] : [])];
}

/** Todos los roles que da el DOJ (cargos, departamentos, Personal DOJ, Colegio de Abogados). */
export const ROLES_DOJ = [...new Set([...CARGOS.map(x => x.cargo), ...Object.values(DEPARTAMENTOS).flatMap(d => d.roles), 'Personal DOJ', 'Colegio de Abogados'])];
const idsDe = nombres => nombres.map(n => ROL[n]).filter(Boolean);

/** Cargos que `m` puede asignar en el departamento `clave`. */
export function cargosPermitidos(m, clave) {
  const d = DEPARTAMENTOS[clave];
  if (!d) return [];
  if (esAdmin(m)) return d.cargos;
  if (d.soloAdmin) return [];
  if (esDireccion(m)) return d.cargos;
  const idxJefe = d.cargos.findIndex(c => d.jefes.includes(c) && m.roles.cache.has(ROL[c]));
  return idxJefe === -1 ? [] : d.cargos.slice(idxJefe + 1);
}
export const esMando = (clave, cargo) => clave === 'direccion' || !!DEPARTAMENTOS[clave]?.jefes.includes(cargo);

/**
 * Deja al miembro con los roles de `cargosNuevos` (lista de cargos) en vez de los cargos del DOJ que tenga.
 * Usa un único roles.set para que la web reciba un solo cambio.
 */
export async function ponerCargos(miembro, cargosNuevos, motivo, { quitarTodoDOJ = false, extraDar = [], extraQuitar = [] } = {}) {
  const quitar = new Set(idsDe([...(quitarTodoDOJ ? ROLES_DOJ : cargosDe(miembro).flatMap(rolesDeCargo)), ...extraQuitar]));
  const dar = new Set(idsDe([...cargosNuevos.flatMap(rolesDeCargo), ...extraDar]));
  const final = new Set([...miembro.roles.cache.keys()].filter(id => id !== miembro.guild.id && !quitar.has(id)));
  for (const id of dar) final.add(id);
  const antes = new Set([...miembro.roles.cache.keys()].filter(id => id !== miembro.guild.id));
  const dados = [...final].filter(id => !antes.has(id)), quitados = [...antes].filter(id => !final.has(id));
  if (dados.length || quitados.length) await miembro.roles.set([...final], motivo);
  return { dados, quitados };
}

export async function enviarLog(client, canal, embeds) {
  const c = await client.channels.fetch(CANAL[canal]).catch(() => null);
  if (!c) return false;
  return c.send({ embeds: [].concat(embeds), allowedMentions: { parse: [] } }).then(() => true).catch(() => false);
}
export const roles = ids => ids.length ? ids.map(id => `<@&${id}>`).join(' ') : '—';
export const pie = e => e.setFooter({ text: FIRMA }).setTimestamp();

/**
 * Contrata a `miembro` como `cargo` en `clave`. La usan /contratar y las contrataciones desde la web.
 * Devuelve { ok, error?, panel, credenciales, mdOk, dados, quitados }.
 */
export async function contratar({ miembro, clave, cargo, nombreIC, obs, porTexto, porUsuario }) {
  const d = DEPARTAMENTOS[clave];
  const motivo = `Contratado por ${porTexto} (${d.nombre} · ${cargo})`;
  let res;
  try {
    res = await ponerCargos(miembro, [...cargosDe(miembro).filter(c => departamentoDe(c) !== clave), cargo], motivo, { extraQuitar: ROLES_A_QUITAR });
  } catch (e) { return { ok: false, error: `No he podido asignar los roles: ${e.message}` }; }

  let avisoApodo = '';
  if (nombreIC) await miembro.setNickname(nombreIC.slice(0, 32), motivo).catch(() => { avisoApodo = 'No he podido cambiarle el apodo (¿es el dueño del servidor?).'; });

  let panel = null;
  if (!SIN_PANEL.includes(cargo)) panel = await webDiferida('contratar', {
    discord_id: miembro.id, usuario: miembro.user.username, personaje: nombreIC || miembro.displayName,
    rango: cargo, mando: esMando(clave, cargo), por: porTexto,
  }, { discord_id: miembro.id, cargo, departamento: d.nombre });
  const textoPanel = !panel ? 'No aplica para este cargo'
    : !panel.ok ? `❌ ${panel.error}`
    : panel.diferido ? '⏳ La web no responde: el acceso se creará en cuanto vuelva y le llegará por MD'
    : { creada: `🆕 Cuenta creada · usuario \`${panel.usuario}\``, vinculada: `🔗 Cuenta existente vinculada · usuario \`${panel.usuario}\``, actualizada: `✅ Ya tenía cuenta · rango actualizado` }[panel.resultado];

  const embed = pie(new EmbedBuilder().setColor(0x2ecc71).setTitle('📥 Nueva contratación').setThumbnail(miembro.user.displayAvatarURL())
    .addFields(
      { name: 'Contratado', value: `${miembro} \`${miembro.user.tag}\`\nID: \`${miembro.id}\``, inline: true },
      { name: 'Departamento', value: `${d.emoji} ${d.nombre}`, inline: true },
      { name: 'Cargo', value: ROL[cargo] ? `<@&${ROL[cargo]}>` : cargo, inline: true },
      { name: 'Nombre IC', value: nombreIC || '—', inline: true },
      { name: 'Contratado por', value: porUsuario ? `${porUsuario} \`${porUsuario.tag}\`` : porTexto, inline: true },
      { name: 'Roles asignados', value: roles(res.dados) },
      { name: 'Acceso al panel', value: textoPanel },
    ));
  if (res.quitados.length) embed.addFields({ name: 'Roles retirados', value: roles(res.quitados) });
  if (obs) embed.addFields({ name: 'Observaciones', value: obs.slice(0, 1000) });
  const logOk = await enviarLog(miembro.client, '📋・log-personal', embed);
  await enviarLog(miembro.client, '📈・ascensos-y-bajas', new EmbedBuilder().setColor(0x2ecc71)
    .setDescription(`📥 ${miembro} entra como **${cargo}** en ${d.emoji} ${d.nombre}.`).setTimestamp());

  const dm = pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle('⚖️ Bienvenido al Departamento de Justicia')
    .setDescription(`Has sido contratado como **${cargo}** en **${d.nombre}**.\nYa tienes acceso a los canales de tu departamento en el servidor.`));
  const credenciales = panel?.ok && panel.pin
    ? `🌐 Panel: ${urlPanel()}\n👤 Usuario: \`${panel.usuario}\`\n🔑 PIN: ||\`${panel.pin}\`||\nPuedes entrar también con el botón «Entrar con Discord» si está activado.` : null;
  if (credenciales) dm.addFields({ name: 'Tu acceso al panel del DOJ', value: credenciales });
  else if (panel?.diferido) dm.addFields({ name: 'Panel del DOJ', value: 'Tu acceso al panel se está preparando: te llegará por MD en cuanto esté listo.' });
  else if (panel?.ok) dm.addFields({ name: 'Panel del DOJ', value: `Tu cuenta \`${panel.usuario}\` ya está activa con tu nuevo rango.\n🌐 ${urlPanel()}` });
  const mdOk = await miembro.send({ embeds: [dm] }).then(() => true).catch(() => false);

  return { ok: true, panel, textoPanel, credenciales, mdOk, logOk, avisoApodo, ...res };
}

// Contratación hecha sin web: cuando la web vuelve y crea/vincula la cuenta, se mandan los datos de acceso por MD
let clienteRef = null;
export const setClientePersonal = c => { clienteRef = c; };
alEntregar('contratar', async (resp, meta) => {
  const u = clienteRef && await clienteRef.users.fetch(meta.discord_id).catch(() => null);
  if (!resp.ok) {
    await enviarLog(clienteRef, '📋・log-personal', pie(new EmbedBuilder().setColor(0xe74c3c).setTitle('⚠️ Acceso al panel no creado')
      .setDescription(`La contratación de <@${meta.discord_id}> como **${meta.cargo}** se hizo sin conexión y la web no ha creado su acceso: ${resp.error}`)));
    return;
  }
  const dm = pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle('🌐 Tu acceso al panel del DOJ')
    .setDescription(resp.pin
      ? `🌐 Panel: ${urlPanel()}\n👤 Usuario: \`${resp.usuario}\`\n🔑 PIN: ||\`${resp.pin}\`||\nPuedes entrar también con el botón «Entrar con Discord» si está activado.`
      : `Tu cuenta \`${resp.usuario}\` ya está activa como **${meta.cargo}**.\n🌐 ${urlPanel()}`));
  await u?.send({ embeds: [dm] }).catch(() => {});
  await enviarLog(clienteRef, '📋・log-personal', pie(new EmbedBuilder().setColor(0x2ecc71)
    .setDescription(`🌐 La web ha vuelto: acceso al panel de <@${meta.discord_id}> (${meta.cargo}) ${resp.resultado === 'creada' ? 'creado' : 'actualizado'} · usuario \`${resp.usuario}\`.`)));
});
