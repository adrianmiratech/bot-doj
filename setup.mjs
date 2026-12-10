// Montaje del servidor DOJ | Siega Community. Idempotente: no duplica lo que ya existe.
import fs from 'fs';
const ENV = process.argv[2] || 'C:/Users/Usuario/Desktop/datos.env';
const env = Object.fromEntries(fs.readFileSync(ENV,'utf8').split(/\r?\n/).filter(l=>l.includes('=')&&!l.trim().startsWith('#')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const G = env.GUILD_ID, BOT = env.CLIENT_ID;
const sleep = ms => new Promise(r=>setTimeout(r,ms));
async function api(method, path, body){
  for(;;){
    const r = await fetch('https://discord.com/api/v10'+path,{method,headers:{Authorization:'Bot '+env.DISCORD_TOKEN,'Content-Type':'application/json','X-Audit-Log-Reason':'Montaje DOJ'},body:body?JSON.stringify(body):undefined});
    if(r.status===429){const j=await r.json();await sleep((j.retry_after||1)*1000+250);continue;}
    const t = await r.text(); const j = t?JSON.parse(t):null;
    if(!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t}`);
    return j;
  }
}
const P = { VIEW:1n<<10n, SEND:1n<<11n, HIST:1n<<16n, REACT:1n<<6n, CONNECT:1n<<20n, SPEAK:1n<<21n, MUTE:1n<<22n, DEAF:1n<<23n, MOVE:1n<<24n, PRIO:1n<<8n,
  MANAGE_MSG:1n<<13n, MENTION:1n<<17n, THREADS_PUB:1n<<35n, SEND_THREADS:1n<<38n, MANAGE_THREADS:1n<<34n, NICKS:1n<<27n, AUDIT:1n<<7n, ADMIN:8n, MODERATE:1n<<40n, ATTACH:1n<<15n, EMBED:1n<<14n };
const or = (...a)=>a.reduce((x,y)=>x|y,0n).toString();
const hex = h=>parseInt(h.replace('#',''),16);

// ───── ROLES (de arriba a abajo) ─────
const SEP = n => ({name:`━━━━ ${n} ━━━━`, color:0, hoist:false, sep:true});
const ROLES = [
  {name:'Administración DOJ', color:hex('#e74c3c'), hoist:true, perms:or(P.ADMIN)},
  {name:'Acceso Logs', color:hex('#546e7a')},
  SEP('DIRECCIÓN'),
  {name:'Fiscal General', color:hex('#f1c40f'), hoist:true, perms:or(P.MANAGE_MSG,P.MENTION,P.MANAGE_THREADS,P.NICKS,P.AUDIT,P.MUTE,P.MOVE,P.MODERATE,P.PRIO)},
  {name:'Fiscal General Adjunto', color:hex('#f4d03f'), hoist:true, perms:or(P.MANAGE_MSG,P.MENTION,P.MANAGE_THREADS,P.NICKS,P.AUDIT,P.MUTE,P.MOVE,P.MODERATE)},
  {name:'Dirección DOJ', color:hex('#d4ac0d')},
  SEP('JUDICATURA'),
  {name:'Juez Presidente del Tribunal Supremo', color:hex('#7d3c98'), hoist:true, perms:or(P.PRIO,P.MUTE,P.MOVE,P.MANAGE_MSG,P.MENTION)},
  {name:'Juez del Tribunal Supremo', color:hex('#8e44ad'), hoist:true, perms:or(P.PRIO,P.MUTE,P.MOVE,P.MANAGE_MSG)},
  {name:'Juez del Tribunal Superior', color:hex('#9b59b6'), hoist:true, perms:or(P.PRIO,P.MUTE,P.MOVE,P.MANAGE_MSG)},
  {name:'Juez de Primera Instancia', color:hex('#af7ac5'), hoist:true, perms:or(P.PRIO,P.MUTE,P.MOVE)},
  {name:'Juez en Prácticas', color:hex('#c39bd3'), hoist:true},
  {name:'Judicatura', color:hex('#6c3483')},
  SEP('FISCALÍA'),
  {name:'Fiscal de Distrito', color:hex('#c0392b'), hoist:true, perms:or(P.MANAGE_MSG,P.MENTION)},
  {name:'Fiscal de Distrito Adjunto', color:hex('#cd4a3c'), hoist:true},
  {name:'Fiscal Jefe', color:hex('#d35b4e'), hoist:true},
  {name:'Fiscal', color:hex('#e06c60'), hoist:true},
  {name:'Fiscal en Prácticas', color:hex('#ec8b81'), hoist:true},
  {name:'Fiscalía', color:hex('#922b21')},
  SEP('ABOGACÍA'),
  {name:'Abogado Jefe', color:hex('#1f618d'), hoist:true, perms:or(P.MANAGE_MSG)},
  {name:'Abogado de Oficio', color:hex('#2e86c1'), hoist:true},
  {name:'Abogado Privado', color:hex('#5dade2'), hoist:true},
  {name:'Abogado en Prácticas', color:hex('#85c1e9'), hoist:true},
  {name:'Abogacía', color:hex('#1a5276')},
  {name:'Colegio de Abogados', color:hex('#21618c')},
  SEP('SAPD'),
  {name:'Jefe SAPD', color:hex('#9a7d0a'), hoist:true, perms:or(P.MUTE,P.MOVE,P.MANAGE_MSG)},
  {name:'Subjefe SAPD', color:hex('#b7950b'), hoist:true, perms:or(P.MUTE,P.MOVE)},
  {name:'Agente SAPD', color:hex('#d4ac0d'), hoist:true},
  {name:'Agente de Sala SAPD', color:hex('#e5be3c'), hoist:true, perms:or(P.MUTE,P.MOVE)},
  {name:'SAPD', color:hex('#7e5109')},
  SEP('SECRETARÍA'),
  {name:'Secretario Judicial Jefe', color:hex('#117a65'), hoist:true, perms:or(P.MANAGE_MSG)},
  {name:'Secretario Judicial', color:hex('#16a085'), hoist:true},
  {name:'Notario', color:hex('#48c9b0'), hoist:true},
  {name:'Secretaría Judicial', color:hex('#0e6655')},
  SEP('ASUNTOS INTERNOS'),
  {name:'Inspector de Asuntos Internos', color:hex('#34495e'), hoist:true, perms:or(P.AUDIT)},
  {name:'Asuntos Internos DOJ', color:hex('#283747')},
  SEP('GENERAL'),
  {name:'Personal DOJ', color:hex('#95a5a6')},
  {name:'Enlace Policial', color:hex('#2c3e50'), hoist:true},
  {name:'Aspirante DOJ', color:hex('#f39c12'), hoist:true},
  {name:'Ciudadano', color:hex('#bdc3c7')},
];

const existingRoles = await api('GET',`/guilds/${G}/roles`);
const R = {}; // nombre -> id
for (const r of existingRoles) R[r.name]=r.id;
R['@everyone']=G;
const created=[];
for (const role of ROLES){
  if (R[role.name]) continue;
  const r = await api('POST',`/guilds/${G}/roles`,{name:role.name,color:role.color||0,hoist:!!role.hoist,mentionable:!role.sep,permissions:role.perms||'0'});
  R[role.name]=r.id; created.push(role.name); console.log('rol +', role.name);
}
// Ordenar: los de la lista arriba quedan por encima (justo bajo el rol del bot)
const all = await api('GET',`/guilds/${G}/roles`);
const botRole = all.find(r=>r.tags?.bot_id===BOT);
const n = ROLES.length;
const positions = ROLES.map((r,i)=>({id:R[r.name], position:n-i}));
await api('PATCH',`/guilds/${G}/roles`, [...positions, {id:botRole.id, position:n+1}]);
console.log('roles ordenados');

// ───── CANALES ─────
const T=0, V=2, C=4;
const allow = (id, ...p)=>({id:R[id], type:0, allow:or(...p), deny:'0'});
const deny  = (id, ...p)=>({id:R[id], type:0, allow:'0', deny:or(...p)});
const ad    = (id, a, d)=>({id:R[id], type:0, allow:or(...a), deny:or(...d)});
const TXT=[P.VIEW,P.SEND,P.HIST,P.REACT,P.ATTACH,P.EMBED,P.SEND_THREADS,P.THREADS_PUB];
const VOZ=[P.VIEW,P.CONNECT,P.SPEAK];
const RO =[P.VIEW,P.HIST,P.REACT];
const priv = (...roles)=>[deny('@everyone',P.VIEW), ...roles.map(r=>allow(r,...TXT,...VOZ))];
const readonly = (writers, viewers=['@everyone'])=>[...viewers.map(v=> v==='@everyone'? ad(v,RO,[P.SEND,P.THREADS_PUB]) : allow(v,...RO)), ...(viewers.includes('@everyone')?[]:[deny('@everyone',P.VIEW)]), ...writers.map(w=>allow(w,...TXT))];
const logsOW = [deny('@everyone',P.VIEW), ad('Acceso Logs',RO,[P.SEND]), ad('Dirección DOJ',RO,[P.SEND]), {id:BOT,type:1,allow:or(...TXT),deny:'0'}];

const LEAD=['Dirección DOJ'];
const STRUCT = [
 {cat:'📢 INFORMACIÓN', ow:readonly([...LEAD,'Secretaría Judicial']), ch:[
   ['👋・bienvenida','Bienvenida al Departamento de Justicia.'],
   ['📜・normativa','Normas del servidor y código de conducta del DOJ.'],
   ['📣・anuncios','Comunicados oficiales del Departamento de Justicia.'],
   ['🏛️・organigrama','Estructura y cargos del Departamento de Justicia.'],
   ['📕・código-penal','Código penal, leyes y procedimientos vigentes.'],
   ['💰・tarifas-y-tasas','Honorarios, tasas judiciales y precios de trámites.'],
   ['❓・preguntas-frecuentes','Dudas habituales sobre trámites y procesos.'],
 ]},
 {cat:'🧾 ATENCIÓN CIUDADANA', ow:[allow('@everyone',...TXT,...VOZ)], ch:[
   ['📨・solicitudes-generales','Cualquier trámite o consulta al DOJ.'],
   ['🧑‍💼・solicitar-abogado','Pide un abogado de oficio o privado. Indica nombre, DNI y motivo.'],
   ['🗂️・denuncias','Presenta una denuncia ante la Fiscalía.'],
   ['🧹・cancelación-antecedentes','Solicitudes de expunción / cancelación de antecedentes penales.'],
   ['🪪・licencias-y-permisos','Licencias de armas, negocios y otros permisos.'],
   ['📝・quejas-y-reclamaciones','Quejas sobre el personal o el funcionamiento del DOJ.'],
   ['🎓・oposiciones-doj','Envía tu solicitud para entrar al Departamento de Justicia.'],
   ['⏳ Sala de Espera', null, V],
 ]},
 {cat:'⚖️ TRIBUNALES', ow:[allow('@everyone',...VOZ,P.HIST), ad('@everyone',[],[P.SEND]), allow('Judicatura',...TXT,P.PRIO,P.MUTE,P.MOVE), allow('SAPD',P.MUTE,P.MOVE), allow('Secretaría Judicial',...TXT)], ch:[
   ['📅・agenda-judicial','Calendario de juicios y vistas.'],
   ['📃・sentencias-públicas','Sentencias y resoluciones firmes publicadas.'],
   ['📢・citaciones','Citaciones judiciales a acusados, testigos y partes.'],
   ['⚖️ Tribunal Supremo', null, V],
   ['⚖️ Sala 1 · Tribunal Superior', null, V],
   ['⚖️ Sala 2 · Tribunal Superior', null, V],
   ['⚖️ Sala de Vistas Rápidas', null, V],
   ['🔒 Sala de Deliberación', null, V, priv('Judicatura')],
   ['🤝 Sala de Reuniones Abogado-Cliente', null, V],
 ]},
 {cat:'🏛️ DOJ · GENERAL', ow:priv('Personal DOJ'), ch:[
   ['💬・chat-doj','Chat general del personal del DOJ.'],
   ['📌・anuncios-internos','Comunicados internos de la dirección.', T, readonly(LEAD,['Personal DOJ'])],
   ['📚・documentación','Manuales, protocolos y guías internas.'],
   ['🧾・plantillas','Plantillas de escritos, órdenes, sentencias e informes.'],
   ['🕒・turnos-y-servicio','Entradas y salidas de servicio.'],
   ['🏖️・ausencias','Avisos de ausencia o inactividad.'],
   ['🎓・formación','Formaciones, exámenes y material de estudio.'],
   ['🗳️・sugerencias-internas','Propuestas de mejora del departamento.'],
   ['🔊 Reunión General', null, V],
   ['🔊 Oficina DOJ', null, V],
 ]},
 {cat:'👨‍⚖️ JUDICATURA', ow:priv('Judicatura',...LEAD), ch:[
   ['💬・chat-jueces','Canal privado de la judicatura.'],
   ['📥・solicitudes-de-órdenes','Peticiones de órdenes de la Fiscalía y la policía.', T, priv('Judicatura',...LEAD,'Fiscalía','Enlace Policial')],
   ['🔎・órdenes-de-registro','Órdenes de registro concedidas.'],
   ['⛓️・órdenes-de-arresto','Órdenes de arresto / busca y captura.'],
   ['🚫・órdenes-de-alejamiento','Órdenes de alejamiento y medidas cautelares.'],
   ['📂・expedientes-judiciales','Expedientes de casos en curso.'],
   ['🧑‍⚖️・sentencias-borrador','Borradores de sentencia antes de publicarse.'],
   ['🔊 Despacho de Jueces', null, V],
 ]},
 {cat:'📁 FISCALÍA', ow:priv('Fiscalía',...LEAD), ch:[
   ['💬・chat-fiscalía','Canal privado de la Fiscalía.'],
   ['📂・casos-abiertos','Casos en instrucción.'],
   ['🗃️・casos-cerrados','Archivo de casos finalizados.'],
   ['🧷・pruebas-y-evidencias','Pruebas, informes y material probatorio.'],
   ['🤝・acuerdos-de-culpabilidad','Propuestas y acuerdos con la defensa.'],
   ['🚓・coordinación-policial','Contacto con los cuerpos policiales.', T, priv('Fiscalía',...LEAD,'Enlace Policial')],
   ['🔊 Despacho Fiscalía', null, V],
 ]},
 {cat:'⚖️ ABOGACÍA', ow:priv('Abogacía',...LEAD), ch:[
   ['💬・chat-abogacía','Canal privado de los abogados del DOJ.'],
   ['👥・clientes-asignados','Asignación de clientes de oficio.'],
   ['📂・casos-abogacía','Seguimiento de casos de la defensa.'],
   ['⚖️・colegio-de-abogados','Canal común de abogados de oficio y privados.', T, priv('Abogacía','Colegio de Abogados',...LEAD)],
   ['🔊 Despacho Abogacía', null, V],
 ]},
 {cat:'🎖️ SAPD', ow:priv('SAPD',...LEAD), ch:[
   ['💬・chat-sapd','Canal privado del SAPD.'],
   ['📋・ejecución-de-órdenes','Órdenes judiciales pendientes de ejecutar.', T, priv('SAPD','Judicatura',...LEAD)],
   ['🚐・custodia-y-traslados','Traslados de detenidos y custodia.'],
   ['🛡️・seguridad-tribunal','Seguridad de salas, jueces y testigos protegidos.'],
   ['🔊 Central SAPD', null, V],
 ]},
 {cat:'📜 SECRETARÍA JUDICIAL', ow:priv('Secretaría Judicial','Judicatura',...LEAD), ch:[
   ['🗄️・registro-de-casos','Registro numerado de todos los casos.'],
   ['🪪・licencias-emitidas','Registro de licencias y permisos concedidos.'],
   ['🧹・antecedentes-cancelados','Registro de expunciones tramitadas.'],
   ['🖋️・notaría','Escrituras, contratos y documentos notariales.', T, priv('Secretaría Judicial','Judicatura',...LEAD,'Colegio de Abogados')],
   ['💵・multas-y-tasas','Control de multas y tasas cobradas.'],
 ]},
 {cat:'🔒 ASUNTOS INTERNOS', ow:priv('Asuntos Internos DOJ',...LEAD), ch:[
   ['🕵️・investigaciones','Investigaciones internas abiertas.'],
   ['⚠️・sanciones-personal','Expedientes disciplinarios y sanciones.'],
   ['🔊 Sala de Interrogatorios AI', null, V],
 ]},
 {cat:'👑 DIRECCIÓN DOJ', ow:priv(...LEAD), ch:[
   ['💬・chat-dirección','Canal privado de la dirección del DOJ.'],
   ['📝・rrhh-contrataciones','Revisión de oposiciones y altas.'],
   ['📈・ascensos-y-bajas','Ascensos, degradaciones y bajas del personal.'],
   ['🗂️・registro-de-personal','Listado de personal y cargos.'],
   ['💼・presupuesto','Gestión económica del departamento.'],
   ['🔊 Despacho Fiscal General', null, V],
 ]},
 {cat:'📋 LOGS', ow:logsOW, ch:[
   ['📋・log-mensajes','Mensajes editados y eliminados.'],
   ['📋・log-miembros','Entradas, salidas y cambios de apodo.'],
   ['📋・log-roles','Asignación y retirada de roles.'],
   ['📋・log-canales','Creación, edición y borrado de canales.'],
   ['📋・log-voz','Entradas, salidas y movimientos en canales de voz.'],
   ['📋・log-moderación','Baneos, expulsiones, aislamientos y avisos.'],
   ['📋・log-invitaciones','Invitaciones creadas y usadas.'],
   ['📋・log-servidor','Cambios en la configuración del servidor.'],
   ['📋・log-casos','Apertura y cierre de casos judiciales.'],
   ['📋・log-órdenes','Órdenes judiciales emitidas, ejecutadas o revocadas.'],
   ['📋・log-sentencias','Sentencias dictadas.'],
   ['📋・log-servicio','Turnos de servicio del personal DOJ.'],
   ['📋・log-personal','Altas, bajas, ascensos y sanciones del personal.'],
   ['📋・log-bot','Errores y eventos del bot.'],
 ]},
];

let chans = await api('GET',`/guilds/${G}/channels`);
const find = (name,type,parent)=>chans.find(c=>c.name===name&&c.type===type&&(parent===undefined||c.parent_id===parent));
const IDS = {roles:R, channels:{}};
let pos=10;
for (const s of STRUCT){
  let cat = find(s.cat,C);
  if(!cat){ cat = await api('POST',`/guilds/${G}/channels`,{name:s.cat,type:C,permission_overwrites:s.ow,position:pos}); chans.push(cat); console.log('cat +',s.cat); }
  pos++;
  for (const [name,topic,type=T,ow] of s.ch){
    let c = find(name,type,cat.id);
    if(!c){
      const body={name,type,parent_id:cat.id,permission_overwrites:ow||s.ow};
      if(topic&&type===T) body.topic=topic;
      c = await api('POST',`/guilds/${G}/channels`,body); chans.push(c); console.log('  +',name);
    }
    IDS.channels[name]=c.id;
  }
}
fs.writeFileSync(new URL('./ids.json', import.meta.url), JSON.stringify(IDS,null,2));
console.log('OK. roles creados:',created.length);
