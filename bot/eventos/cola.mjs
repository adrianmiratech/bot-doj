// Conexión con el panel web: al arrancar manda los departamentos y cada 10 s recoge los avisos pendientes
// (denuncias, exámenes, cambios de rango/estado hechos en la web, sanciones, oposiciones, contrataciones).
import { Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { env, DEPARTAMENTOS, CANAL } from '../config.mjs';
import { web, webDiferida, setUrlWeb, urlPanel, setLogger, alCambiarConexion, estadoWeb } from '../lib/web.mjs';
import { cargosDe, departamentoDe, ponerCargos, enviarLog, pie, roles, contratar, setClientePersonal } from '../lib/personal.mjs';
import { publicarSancion, publicarFinSancion } from '../lib/sanciones.mjs';
import { avisarOposicion } from './oposiciones.mjs';
import { comprobarVersionTickets } from './tickets.mjs';
import { publicarAnuncio } from './anuncios.mjs';
import { publicarAgenda, publicarSentencia, publicarCitacion } from './juzgado.mjs';

const INTERVALO = 15_000;   // cada cuánto recoge avisos de la web (más a menudo hace que el hosting lo tome por un ataque)
const boton = (url, txt = 'Abrir en el panel') => url ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel(txt))] : [];

export function registrar(client, logBot) {
  let ocupado = false, avisadoCaida = false, configEnviada = false;

  async function enviarConfig() {
    const deps = Object.fromEntries(Object.entries(DEPARTAMENTOS).map(([k, d]) => [k, { nombre: d.nombre, emoji: d.emoji, cargos: d.cargos, oposiciones: !!d.oposiciones }]));
    const g = await client.guilds.fetch(env.GUILD_ID); await g.roles.fetch();
    const roles = g.roles.cache.filter(r => r.id !== g.id && !r.managed && !r.name.startsWith('━')).sort((a, b) => b.position - a.position).map(r => r.name);
    const r = await web('config', { departamentos: deps, roles });
    if (!r.ok) return logBot(`No he podido enviar la configuración a la web: ${r.error}`);
    configEnviada = true;
    setUrlWeb(r.url);
    if (r.cargos_sin_rango?.length) console.log('Cargos sin rango en la web (no tendrán acceso al panel):', r.cargos_sin_rango.join(', '));
  }

  const handlers = {
    async aviso_direccion(d, guild) {
      const e = pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle(d.titulo || 'Aviso del panel').setDescription(String(d.texto || '').slice(0, 4000)));
      const c = await client.channels.fetch(CANAL['💬・chat-dirección']).catch(() => null);
      if (!c) throw new Error('No encuentro el canal de dirección');
      await c.send({ embeds: [e], components: boton(d.enlace), allowedMentions: { parse: [] } });
    },
    async md(d) {
      const u = await client.users.fetch(d.discord_id).catch(() => null);
      if (!u) throw new Error('Usuario no encontrado');
      await u.send({ embeds: [pie(new EmbedBuilder().setColor(0xd4ac0d).setTitle(d.titulo || 'Aviso del DOJ').setDescription(String(d.texto || '').slice(0, 4000)))], components: boton(d.enlace, 'Ver en el panel') })
        .catch(() => { throw new Error('MD cerrados'); });
    },
    // Cambio de rango o estado hecho en el panel web → roles en Discord
    async sync_miembro(d, guild) {
      const m = d.miembro; if (!m?.discord_id) return;
      const miembro = await guild.members.fetch(m.discord_id).catch(() => null);
      if (!miembro) return;
      const motivo = `Panel web (${d.por || 'mando'})`;
      const actuales = cargosDe(miembro);
      let res, que;
      if (m.estado === 'suspendida') {
        if (!actuales.length) return;
        res = await ponerCargos(miembro, [], motivo, { quitarTodoDOJ: true }); que = '🔒 Cuenta suspendida en el panel → roles del DOJ retirados';
      } else if (m.estado === 'activa') {
        const clave = departamentoDe(m.rango);
        if (!clave) { if (d.cambios?.rango) que = `ℹ️ El rango «${m.rango}» no es un cargo de Discord: roles sin cambios`; else return; res = { dados: [], quitados: [] }; }
        else {
          // Sustituye el cargo de ese departamento y conserva los de otros
          const otros = actuales.filter(c => departamentoDe(c) !== clave);
          res = await ponerCargos(miembro, [...otros, m.rango], motivo);
          if (!res.dados.length && !res.quitados.length) return;
          que = `🔄 ${actuales.join(', ') || 'Sin cargo'} → **${m.rango}**`;
        }
      } else return;
      await enviarLog(client, '📋・log-personal', pie(new EmbedBuilder().setColor(0x9b59b6).setTitle('🔄 Cambio desde el panel web')
        .addFields(
          { name: 'Miembro', value: `${miembro} \`${miembro.user.tag}\``, inline: true },
          { name: 'Hecho por', value: d.por || '—', inline: true },
          { name: 'Cambio', value: que },
          ...(res.dados.length ? [{ name: 'Roles dados', value: roles(res.dados) }] : []),
          ...(res.quitados.length ? [{ name: 'Roles retirados', value: roles(res.quitados) }] : []),
        )));
    },
    async sancion(d, guild) {
      const s = d.sancion; if (!s) return;
      const miembro = s.discord_id ? await guild.members.fetch(s.discord_id).catch(() => null) : null;
      if (s.tipo === 'expulsion' && miembro) await ponerCargos(miembro, [], `Expulsión desde el panel (${s.por})`, { quitarTodoDOJ: true, extraDar: ['Ciudadano'] }).catch(e => logBot(`Expulsión: ${e.message}`));
      await publicarSancion(client, s, { miembro });
    },
    async sancion_fin(d) { if (d.sancion) await publicarFinSancion(client, d.sancion, d.estado, d.por); },
    async oposicion(d, guild) { await avisarOposicion(client, guild, d); },
    async anuncio(d) { await publicarAnuncio(client, d); },
    // Juzgado (portal web): agenda judicial (mensaje + evento de Discord) y sentencias públicas
    async agenda(d) { await publicarAgenda(client, d.agenda, logBot); },
    async sentencia(d) { await publicarSentencia(client, d.sentencia); },
    async citacion(d) { await publicarCitacion(client, d.citacion); },
    async md_juzgado(d) { await handlers.md(d); },
    // Contratación pedida desde Panel › Oposiciones
    async contratar(d, guild) {
      const miembro = await guild.members.fetch(d.discord_id).catch(() => null);
      const fin = async (ok, error) => webDiferida('contratado', { oposicion_id: d.oposicion_id, ok, error });
      if (!miembro) { await fin(false, 'No está en el servidor de Discord'); throw new Error('Opositor no está en el servidor'); }
      if (!DEPARTAMENTOS[d.departamento]?.cargos.includes(d.cargo)) { await fin(false, 'Cargo no válido'); throw new Error('Cargo no válido'); }
      const porUsuario = d.por_discord_id ? await client.users.fetch(d.por_discord_id).catch(() => null) : null;
      const r = await contratar({ miembro, clave: d.departamento, cargo: d.cargo, nombreIC: d.nombre_ic, obs: `Oposición #${d.oposicion_id} (desde el panel web)`, porTexto: `${d.por} (panel web)`, porUsuario });
      await fin(r.ok, r.error);
      if (!r.ok) throw new Error(r.error);
      if (!r.mdOk && r.credenciales) await handlers.aviso_direccion({ titulo: '⚠️ Credenciales sin entregar', texto: `${miembro} tiene los MD cerrados y no ha recibido su acceso al panel. Usuario: \`${r.panel.usuario}\`. Genérale un PIN nuevo desde Panel › Miembros o que use «Entrar con Discord».` });
    },
  };

  async function procesar() {
    if (ocupado) return; ocupado = true;
    try {
      const r = await web('cola');
      if (!r.ok) {
        if (!avisadoCaida && r.sinWeb) avisadoCaida = true;   // el aviso lo da alCambiarConexion
        else if (!avisadoCaida) { avisadoCaida = true; await logBot(`No llego al panel web: ${r.error}. Seguiré intentándolo.`); }
        return;
      }
      avisadoCaida = false;
      if (!configEnviada) await enviarConfig().catch(e => logBot(`Configuración: ${e.message}`));
      setUrlWeb(r.url);
      comprobarVersionTickets(r.ticket_version);
      const guild = await client.guilds.fetch(env.GUILD_ID);
      for (const it of r.items) {
        try {
          if (!handlers[it.tipo]) throw new Error(`Tipo desconocido: ${it.tipo}`);
          await handlers[it.tipo](it.datos, guild);
        } catch (e) {
          await webDiferida('cola_hecho', { id: it.id, error: e.message });
          if (!['MD cerrados'].includes(e.message)) await logBot(`Aviso de la web #${it.id} (${it.tipo}): ${e.message}`);
        }
      }
    } finally { ocupado = false; }
  }

  setLogger(logBot);
  setClientePersonal(client);
  // Modo sin web: el bot sigue funcionando y avisa en el log cuando la web cae y cuando vuelve
  alCambiarConexion('caida', motivo => logBot(`⚠️ Sin conexión con el panel web (${motivo}). El bot sigue funcionando: tickets, sanciones, bajas, rangos y anuncios se guardan y se subirán solos cuando vuelva.`));
  alCambiarConexion('vuelta', desde => {
    const min = Math.round((Date.now() - desde) / 60000), p = estadoWeb().pendientes;
    logBot(`✅ Panel web de nuevo disponible tras ${min} min sin conexión.` + (p ? ` Subiendo ${p} cambio(s) pendiente(s)…` : ''));
  });

  client.once(Events.ClientReady, async () => {
    await enviarConfig();
    await procesar();
    setInterval(procesar, INTERVALO);
  });
}
