// Bot DOJ | Siega Community. Carga los comandos de ./comandos y los registra en el servidor.
import fs from 'fs';
import { Client, GatewayIntentBits, Partials, Events, REST, Routes, MessageFlags, EmbedBuilder } from 'discord.js';
import { env, CANAL } from './config.mjs';

const comandos = new Map();
for (const f of fs.readdirSync(new URL('./comandos/', import.meta.url)).filter(f => f.endsWith('.mjs'))) {
  const mod = await import(new URL(`./comandos/${f}`, import.meta.url));
  comandos.set(mod.data.name, mod);
}

const I = GatewayIntentBits;
const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildModeration, I.GuildInvites, I.GuildVoiceStates, I.GuildMessages, I.MessageContent, I.GuildEmojisAndStickers],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
});

async function logBot(texto) {
  console.error(new Date().toISOString(), texto);
  const c = await client.channels.fetch(CANAL['📋・log-bot']).catch(() => null);
  await c?.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle('⚠️ Error del bot').setDescription(String(texto).slice(0, 4000)).setTimestamp()] }).catch(() => {});
}

client.once(Events.ClientReady, async c => {
  const rest = new REST().setToken(env.DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(env.CLIENT_ID, env.GUILD_ID), { body: [...comandos.values()].map(m => m.data.toJSON()) });
  console.log(`Conectado como ${c.user.tag}. Comandos: ${[...comandos.keys()].join(', ')}`);
});

client.on(Events.InteractionCreate, async i => {
  // Solo comandos registrados en este servidor (ignora los globales antiguos de doj-portal)
  if (i.guildId !== env.GUILD_ID || i.commandGuildId !== env.GUILD_ID) return;
  const cmd = comandos.get(i.commandName);
  if (!cmd) return;
  try {
    if (i.isAutocomplete()) return await cmd.autocomplete?.(i);
    if (i.isChatInputCommand()) return await cmd.execute(i);
  } catch (e) {
    await logBot(`/${i.commandName} (${i.user?.tag}): ${e.stack || e}`);
    if (i.isRepliable()) {
      const msg = { content: '❌ Ha ocurrido un error. Queda registrado en los logs.', flags: MessageFlags.Ephemeral };
      await (i.deferred || i.replied ? i.editReply(msg) : i.reply(msg)).catch(() => {});
    }
  }
});

// Eventos (bienvenida, logs...) de ./eventos
for (const f of fs.readdirSync(new URL('./eventos/', import.meta.url)).filter(f => f.endsWith('.mjs'))) {
  (await import(new URL(`./eventos/${f}`, import.meta.url))).registrar(client, logBot);
}

process.on('unhandledRejection', e => logBot(`unhandledRejection: ${e?.stack || e}`));
client.login(env.DISCORD_TOKEN);
