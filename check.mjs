import fs from 'fs';
const env = Object.fromEntries(fs.readFileSync('C:/Users/Usuario/Desktop/datos.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const H={Authorization:'Bot '+env.DISCORD_TOKEN};
const ch=await (await fetch(`https://discord.com/api/v10/guilds/${env.GUILD_ID}/channels`,{headers:H})).json();
const ids=JSON.parse(fs.readFileSync('ids.json'));
const mism=Object.entries(ids.channels).filter(([n,id])=>ch.find(c=>c.id===id)?.name!==n).map(([n,id])=>`${n} => ${ch.find(c=>c.id===id)?.name}`);
console.log('total canales',ch.length,'nombres cambiados por Discord:',mism.length); mism.slice(0,5).forEach(x=>console.log(' ',x));
const ro=(await (await fetch(`https://discord.com/api/v10/guilds/${env.GUILD_ID}/roles`,{headers:H})).json()).sort((a,b)=>b.position-a.position);
console.log(ro.slice(0,6).map(r=>r.position+' '+r.name).join('\n'),'\n...',ro.slice(-3).map(r=>r.position+' '+r.name).join(' | '));
