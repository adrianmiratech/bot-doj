// Da a Encargado DOJ y Staff DOJ acceso explícito a todos los canales (idempotente).
import fs from 'fs';
import { env } from './bot/config.mjs';
const API = 'https://discord.com/api/v10', H = { Authorization: 'Bot ' + env.DISCORD_TOKEN, 'Content-Type': 'application/json' };
async function req(m, u, b) {
  for (;;) {
    const r = await fetch(API + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined });
    if (r.status === 429) { const j = await r.json(); await new Promise(s => setTimeout(s, (j.retry_after ?? 1) * 1000 + 100)); continue; }
    if (!r.ok) throw new Error(`${m} ${u} ${r.status} ${await r.text()}`);
    return r.status === 204 ? null : r.json();
  }
}
const roles = await req('GET', `/guilds/${env.GUILD_ID}/roles`);
const objetivo = ['Encargado DOJ', 'Staff DOJ'].map(n => roles.find(r => r.name === n)).filter(Boolean);
const P = [10, 11, 16, 20, 21, 15, 14, 6, 31, 38, 25].reduce((a, b) => a | (1n << BigInt(b)), 0n); // ver, escribir, historial, conectar, hablar, adjuntos, enlaces, reacciones, comandos, hilos, voz por actividad
const canales = await req('GET', `/guilds/${env.GUILD_ID}/channels`);
let n = 0;
for (const c of canales) for (const r of objetivo) {
  const ow = c.permission_overwrites?.find(o => o.id === r.id);
  const allow = (BigInt(ow?.allow ?? 0) | P).toString(), deny = (BigInt(ow?.deny ?? 0) & ~P).toString();
  if (ow && ow.allow === allow && ow.deny === deny) continue;
  await req('PUT', `/channels/${c.id}/permissions/${r.id}`, { type: 0, allow, deny }); n++;
}
const ids = JSON.parse(fs.readFileSync(new URL('./ids.json', import.meta.url)));
for (const r of objetivo) ids.roles[r.name] = r.id;
fs.writeFileSync(new URL('./ids.json', import.meta.url), JSON.stringify(ids, null, 2));
console.log(`Permisos aplicados: ${n} (canales: ${canales.length}, roles: ${objetivo.map(r => r.name).join(', ')})`);
