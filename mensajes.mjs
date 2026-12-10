// Publica los mensajes informativos (solo en canales vacíos)
import fs from 'fs';
const env = Object.fromEntries(fs.readFileSync(process.argv[2]||'C:/Users/Usuario/Desktop/datos.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(m,p,b){for(;;){const r=await fetch('https://discord.com/api/v10'+p,{method:m,headers:{Authorization:'Bot '+env.DISCORD_TOKEN,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(r.status===429){await sleep(((await r.json()).retry_after||1)*1000+250);continue;}const t=await r.text();if(!r.ok)throw new Error(`${m} ${p} ${r.status} ${t}`);return t?JSON.parse(t):null;}}
const {roles:R, channels:C} = JSON.parse(fs.readFileSync(new URL('./ids.json',import.meta.url)));
const ch=n=>`<#${C[n]}>`, ro=n=>`<@&${R[n]}>`;
const GOLD=0xd4ac0d, F={text:'Departamento de Justicia · DOJ | Siega Community'};
const E=(title,description,color=GOLD,fields)=>({title,description,color,footer:F,...(fields?{fields}:{})});

const MSG = {
'👋・bienvenida':[E('⚖️ Bienvenido al Departamento de Justicia',
`Este es el servidor oficial del **Departamento de Justicia (DOJ)** de Siega Community.

Aquí se gestionan los tribunales, la Fiscalía, la Abogacía, los SAPD y la Secretaría Judicial.

📜 Lee la ${ch('📜・normativa')} antes de nada.
🏛️ Consulta el ${ch('🏛️・organigrama')} para conocer los cargos.
🧾 ¿Necesitas un trámite? Ve a **Atención Ciudadana**: ${ch('📨・solicitudes-generales')}, ${ch('🧑‍💼・solicitar-abogado')}, ${ch('🗂️・denuncias')}.
🎓 ¿Quieres formar parte del DOJ? ${ch('🎓・oposiciones-doj')}.`)],
'📜・normativa':[E('📜 Normativa del servidor',
`**1.** Respeto absoluto a todos los miembros, dentro y fuera de rol.
**2.** En las salas de juicio se habla solo cuando el juez concede la palabra.
**3.** Prohibido difundir información de canales privados del DOJ (filtraciones = expulsión).
**4.** Las solicitudes se hacen en el canal correspondiente y con el formato indicado.
**5.** No se hace spam ni se menciona al personal sin motivo.
**6.** Las decisiones judiciales solo se recurren por la vía oficial (recurso ante el Tribunal Supremo).
**7.** El personal del DOJ debe ser imparcial y no puede intervenir en casos en los que tenga interés personal.
**8.** El incumplimiento puede conllevar sanciones internas, retirada de cargo o expulsión del servidor.`,0xe74c3c)],
'🏛️・organigrama':[E('🏛️ Organigrama del Departamento de Justicia','Estructura jerárquica del DOJ, de mayor a menor rango.',GOLD,[
 {name:'👑 Dirección',value:`${ro('Fiscal General')}\n${ro('Fiscal General Adjunto')}`},
 {name:'👨‍⚖️ Judicatura',value:`${ro('Juez Presidente del Tribunal Supremo')}\n${ro('Juez del Tribunal Supremo')}\n${ro('Juez del Tribunal Superior')}\n${ro('Juez de Primera Instancia')}\n${ro('Juez en Prácticas')}`},
 {name:'📁 Fiscalía',value:`${ro('Fiscal de Distrito')}\n${ro('Fiscal de Distrito Adjunto')}\n${ro('Fiscal Jefe')}\n${ro('Fiscal')}\n${ro('Fiscal en Prácticas')}`},
 {name:'⚖️ Abogacía',value:`${ro('Abogado Jefe')}\n${ro('Abogado de Oficio')}\n${ro('Abogado Privado')}\n${ro('Abogado en Prácticas')}`},
 {name:'🎖️ SAPD',value:`${ro('Jefe SAPD')}\n${ro('Subjefe SAPD')}\n${ro('Agente SAPD')}\n${ro('Agente de Sala SAPD')}`},
 {name:'📜 Secretaría Judicial',value:`${ro('Secretario Judicial Jefe')}\n${ro('Secretario Judicial')}\n${ro('Notario')}`},
 {name:'🔒 Asuntos Internos',value:`${ro('Inspector de Asuntos Internos')}`},
])],
'❓・preguntas-frecuentes':[E('❓ Preguntas frecuentes','',0x3498db,[
 {name:'¿Cómo consigo un abogado?',value:`Escribe en ${ch('🧑‍💼・solicitar-abogado')} con el formato fijado. Si no puedes pagarlo, se te asignará un Abogado de Oficio.`},
 {name:'¿Cómo pongo una denuncia?',value:`En ${ch('🗂️・denuncias')}. La Fiscalía la revisará y te contactará.`},
 {name:'¿Puedo borrar mis antecedentes?',value:`Solicítalo en ${ch('🧹・cancelación-antecedentes')}. Lo resolverá un juez.`},
 {name:'¿Dónde veo cuándo es mi juicio?',value:`En ${ch('📅・agenda-judicial')} y ${ch('📢・citaciones')}.`},
 {name:'¿Cómo entro a trabajar en el DOJ?',value:`Envía tu solicitud en ${ch('🎓・oposiciones-doj')}.`},
])],
'🧑‍💼・solicitar-abogado':[E('🧑‍💼 Solicitar abogado','Copia y rellena este formato:\n```\nNombre y apellidos (IC):\nDNI / ID:\nTeléfono (IC):\nMotivo / delito imputado:\n¿Abogado de oficio o privado?:\nDisponibilidad horaria:\n```',0x2e86c1)],
'🗂️・denuncias':[E('🗂️ Presentar denuncia','```\nDenunciante (nombre IC):\nDenunciado (si se conoce):\nFecha y hora de los hechos:\nLugar:\nDescripción de los hechos:\nPruebas (imágenes, vídeos, testigos):\n```',0xc0392b)],
'🧹・cancelación-antecedentes':[E('🧹 Cancelación de antecedentes','```\nNombre y apellidos (IC):\nDNI / ID:\nDelitos a cancelar:\nFecha de la última condena:\nMotivo de la solicitud:\n```\nSe requiere no tener causas pendientes.',0x16a085)],
'🪪・licencias-y-permisos':[E('🪪 Licencias y permisos','```\nNombre y apellidos (IC):\nDNI / ID:\nTipo de licencia/permiso:\nMotivo:\n¿Antecedentes penales?:\n```',0x16a085)],
'🎓・oposiciones-doj':[E('🎓 Oposiciones al DOJ','```\nNombre OOC / Edad OOC:\nNombre IC:\nPuesto al que optas (Juez, Fiscal, Abogado, Secretario):\nExperiencia previa en rol judicial:\n¿Por qué quieres entrar en el DOJ?:\nDisponibilidad horaria:\n```\nLa Dirección revisará tu solicitud. No preguntes por el estado de la misma.',0xf39c12)],
'📥・solicitudes-de-órdenes':[E('📥 Solicitud de orden judicial','```\nSolicitante (agente/fiscal + placa):\nTipo de orden (registro / arresto / alejamiento / intervención):\nPersona o lugar afectado:\nDelitos investigados:\nIndicios y pruebas que la justifican:\nUrgencia:\n```',0x8e44ad)],
'🧾・plantillas':[
 E('🧾 Plantilla · Sentencia','```\nTRIBUNAL: \nCASO Nº: \nJUEZ: \nACUSADO: \nFISCAL: \t\tDEFENSA: \nHECHOS PROBADOS:\n\nFUNDAMENTOS:\n\nFALLO: CULPABLE / NO CULPABLE de ...\nPENA: ... meses / multa de ... $\nFecha y firma:\n```',0x8e44ad),
 E('🧾 Plantilla · Orden judicial','```\nORDEN Nº: \nTIPO: Registro / Arresto / Alejamiento\nEMITIDA POR (juez): \nCONTRA: \nMOTIVO: \nVALIDEZ: hasta ...\nEJECUTA: SAPD / LSPD\n```',0xd4ac0d),
 E('🧾 Plantilla · Apertura de caso','```\nCASO Nº: \nFISCAL ASIGNADO: \nACUSADO: \nDELITOS: \nPRUEBAS: \nESTADO: Instrucción / Juicio / Cerrado\n```',0xc0392b),
],
'🕒・turnos-y-servicio':[E('🕒 Turnos de servicio','Formato:\n```\nENTRADA | Nombre | Cargo | hh:mm\nSALIDA  | Nombre | Cargo | hh:mm\n```',0x95a5a6)],
};
for (const [n,id] of Object.entries(C)) if (n.startsWith('📋・log-')) {
  const topic = {'📋・log-mensajes':'Mensajes editados y eliminados.','📋・log-miembros':'Entradas, salidas y cambios de apodo.','📋・log-roles':'Asignación y retirada de roles.','📋・log-canales':'Creación, edición y borrado de canales.','📋・log-voz':'Actividad en canales de voz.','📋・log-moderación':'Baneos, expulsiones, aislamientos y avisos.','📋・log-invitaciones':'Invitaciones creadas y usadas.','📋・log-servidor':'Cambios en la configuración del servidor.','📋・log-casos':'Apertura y cierre de casos judiciales.','📋・log-órdenes':'Órdenes judiciales emitidas, ejecutadas o revocadas.','📋・log-sentencias':'Sentencias dictadas.','📋・log-servicio':'Turnos de servicio del personal.','📋・log-personal':'Altas, bajas, ascensos y sanciones.','📋・log-bot':'Errores y eventos del bot.'}[n];
  MSG[n]=[E(`📋 ${n.split('・')[1]}`,`${topic}\nCanal de solo lectura: lo escribe únicamente el bot.`,0x546e7a)];
}
const PIN = new Set(['📜・normativa','🧑‍💼・solicitar-abogado','🗂️・denuncias','🧹・cancelación-antecedentes','🪪・licencias-y-permisos','🎓・oposiciones-doj','📥・solicitudes-de-órdenes','🕒・turnos-y-servicio']);
for (const [n,embeds] of Object.entries(MSG)) {
  const id=C[n]; const prev=await api('GET',`/channels/${id}/messages?limit=1`);
  if (prev.length) continue;
  for (const e of embeds){ const m=await api('POST',`/channels/${id}/messages`,{embeds:[e],allowed_mentions:{parse:[]}}); if(PIN.has(n)) await api('PUT',`/channels/${id}/pins/${m.id}`); }
  console.log('msg ->',n);
}
await api('PATCH',`/guilds/${env.GUILD_ID}`,{system_channel_id:C['👋・bienvenida']});
console.log('canal de bienvenida del sistema configurado');
