import fs from 'fs';
const env = Object.fromEntries(fs.readFileSync('C:/Users/Usuario/Desktop/datos.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(m,p,b){for(;;){const r=await fetch('https://discord.com/api/v10'+p,{method:m,headers:{Authorization:'Bot '+env.DISCORD_TOKEN,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(r.status===429){await sleep(((await r.json()).retry_after||1)*1000+250);continue;}const t=await r.text();if(!r.ok)throw new Error(`${m} ${p} ${r.status} ${t}`);return t?JSON.parse(t):null;}}
const G=env.GUILD_ID;
const ROLES={'━━━━ US MARSHALS ━━━━':'━━━━ SAPD ━━━━','Marshal Jefe':'Jefe SAPD','Marshal Adjunto':'Subjefe SAPD','Marshal':'Agente SAPD','Alguacil de Sala':'Agente de Sala SAPD','US Marshals':'SAPD',
 '━━━━ DEFENSA ━━━━':'━━━━ ABOGACÍA ━━━━','Defensor Público Jefe':'Abogado Jefe','Defensor Público':'Abogado de Oficio','Defensa Pública':'Abogacía'};
const CH={'🎖️ US MARSHALS':'🎖️ SAPD','💬・chat-marshals':'💬・chat-sapd','🔊 Central Marshals':'🔊 Central SAPD',
 '🛡️ DEFENSA':'⚖️ ABOGACÍA','💬・chat-defensa-pública':'💬・chat-abogacía','📂・casos-defensa':'📂・casos-abogacía','🔊 Despacho Defensa':'🔊 Despacho Abogacía'};
const TOPIC={'💬・chat-sapd':'Canal privado del SAPD.','💬・chat-abogacía':'Canal privado de los abogados del DOJ.','📂・casos-abogacía':'Seguimiento de casos de los abogados.','📋・ejecución-de-órdenes':'Órdenes judiciales pendientes de ejecutar por el SAPD.','🛡️・seguridad-tribunal':'Seguridad de salas, jueces y testigos protegidos (SAPD).','⚖️・colegio-de-abogados':'Canal común de abogados de oficio y privados.'};
const TXT=[['US Marshals','SAPD'],['🎖️ US Marshals','🎖️ SAPD'],['US Marshals / LSPD','SAPD / LSPD'],['🛡️ Defensa','⚖️ Abogacía'],['Defensa Pública','Abogacía'],['Defensor Público','Abogado de Oficio']];

const roles=await api('GET',`/guilds/${G}/roles`);
for(const r of roles) if(ROLES[r.name]){await api('PATCH',`/guilds/${G}/roles/${r.id}`,{name:ROLES[r.name]});console.log('rol',r.name,'->',ROLES[r.name]);}
const chans=await api('GET',`/guilds/${G}/channels`);
for(const c of chans){
  const name=CH[c.name]||c.name, body={};
  if(CH[c.name]) body.name=name;
  if(TOPIC[name]) body.topic=TOPIC[name];
  if(Object.keys(body).length){await api('PATCH',`/channels/${c.id}`,body);console.log('canal',c.name,'->',name);}
}
// Mensajes del bot con textos antiguos
const sub=s=>{for(const[a,b] of TXT.sort((x,y)=>y[0].length-x[0].length)) s=s.split(a).join(b); return s;};
for(const c of chans.filter(c=>c.type===0)){
  const msgs=await api('GET',`/channels/${c.id}/messages?limit=20`);
  for(const m of msgs) if(m.author.id===env.CLIENT_ID&&m.embeds.length){
    const old=JSON.stringify(m.embeds), nu=sub(old);
    if(old!==nu){await api('PATCH',`/channels/${c.id}/messages/${m.id}`,{embeds:JSON.parse(nu)});console.log('mensaje actualizado en',c.name);}
  }
}
// Actualizar ids.json y scripts locales
const ids=JSON.parse(fs.readFileSync('ids.json'));
for(const[a,b] of Object.entries(ROLES)) if(ids.roles[a]){ids.roles[b]=ids.roles[a];delete ids.roles[a];}
for(const[a,b] of Object.entries(CH)) if(ids.channels[a]){ids.channels[b]=ids.channels[a];delete ids.channels[a];}
fs.writeFileSync('ids.json',JSON.stringify(ids,null,2));
for(const f of ['setup.mjs','mensajes.mjs']){let s=fs.readFileSync(f,'utf8');
  for(const[a,b] of [...Object.entries(CH),...Object.entries(ROLES)].sort((x,y)=>y[0].length-x[0].length)){s=s.split(`'${a}'`).join(`'${b}'`).split(`ro('${a}')`).join(`ro('${b}')`);}
  s=sub(s).replace("SEP('US MARSHALS')","SEP('SAPD')").replace("SEP('DEFENSA')","SEP('ABOGACÍA')");
  for(const[n,t] of Object.entries(TOPIC)) s=s.replace(new RegExp(`\['${n}','[^']*'`),`['${n}','${t}'`);
  fs.writeFileSync(f,s);}
console.log('OK');
