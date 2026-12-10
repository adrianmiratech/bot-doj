import fs from 'fs';
const env = Object.fromEntries(fs.readFileSync('C:/Users/Usuario/Desktop/datos.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(m,p,b){for(;;){const r=await fetch('https://discord.com/api/v10'+p,{method:m,headers:{Authorization:'Bot '+env.DISCORD_TOKEN,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(r.status===429){await sleep(((await r.json()).retry_after||1)*1000+250);continue;}const t=await r.text();if(!r.ok)throw new Error(`${m} ${p} ${r.status} ${t}`);return t?JSON.parse(t):null;}}
const NEW='1580491756326093022';
const ids=JSON.parse(fs.readFileSync('ids.json','utf8')); const OLD=ids.channels['📜・normativa'];
const all=await api('GET',`/guilds/${env.GUILD_ID}/channels`);
const cat=all.find(c=>c.type===4&&c.name==='📢 INFORMACIÓN'), nu=all.find(c=>c.id===NEW);
console.log('está en INFORMACIÓN:',nu.parent_id===cat.id,'| overwrites del canal:',JSON.stringify(nu.permission_overwrites));
const bienv=all.find(c=>c.id===ids.channels['👋・bienvenida']);
await api('PATCH',`/channels/${NEW}`,{parent_id:cat.id,permission_overwrites:cat.permission_overwrites,topic:'Normas del servidor y código de conducta del DOJ.',position:bienv.position+1});
const E={title:'📜 Normativa del servidor',color:0xe74c3c,footer:{text:'Departamento de Justicia · DOJ | Siega Community'},description:
`**1.** Respeto absoluto a todos los miembros, dentro y fuera de rol.
**2.** En las salas de juicio se habla solo cuando el juez concede la palabra.
**3.** Prohibido difundir información de canales privados del DOJ (filtraciones = expulsión).
**4.** Las solicitudes se hacen en el canal correspondiente y con el formato indicado.
**5.** No se hace spam ni se menciona al personal sin motivo.
**6.** Las decisiones judiciales solo se recurren por la vía oficial (recurso ante el Tribunal Supremo).
**7.** El personal del DOJ debe ser imparcial y no puede intervenir en casos en los que tenga interés personal.
**8.** El incumplimiento puede conllevar sanciones internas, retirada de cargo o expulsión del servidor.`};
const prev=await api('GET',`/channels/${NEW}/messages?limit=5`);
if(!prev.length){const m=await api('POST',`/channels/${NEW}/messages`,{embeds:[E]});await api('PUT',`/channels/${NEW}/pins/${m.id}`);console.log('normativa publicada y fijada');}
for(const c of all.filter(c=>c.type===0)){
  for(const m of await api('GET',`/channels/${c.id}/messages?limit=20`)) if(m.type===0&&m.author.id===env.CLIENT_ID){
    const s=JSON.stringify(m.embeds); if(s.includes(OLD)){await api('PATCH',`/channels/${c.id}/messages/${m.id}`,{embeds:JSON.parse(s.split(OLD).join(NEW))});console.log('enlace actualizado en',c.name);}
  }
}
ids.channels['📜・normativa']=NEW; fs.writeFileSync('ids.json',JSON.stringify(ids,null,2));
const g=await api('GET',`/guilds/${env.GUILD_ID}`); console.log('canal de reglas de la comunidad =',g.rules_channel_id===NEW);
