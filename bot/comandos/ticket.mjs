// /ticket añadir|quitar: mete o saca a alguien de un ticket (solo personal que lo atiende).
import { SlashCommandBuilder, MessageFlags, EmbedBuilder } from 'discord.js';
import { datosCanal, esStaff, cargarConfig } from '../eventos/tickets.mjs';

export const data = new SlashCommandBuilder()
  .setName('ticket')
  .setDescription('Gestiona el ticket en el que estás')
  .setDMPermission(false)
  .addSubcommand(s => s.setName('añadir').setDescription('Añade a alguien a este ticket').addUserOption(o => o.setName('usuario').setDescription('Persona').setRequired(true)))
  .addSubcommand(s => s.setName('quitar').setDescription('Saca a alguien de este ticket').addUserOption(o => o.setName('usuario').setDescription('Persona').setRequired(true)));

export async function execute(i) {
  const d = datosCanal(i.channel);
  if (!d.ticket) return i.reply({ content: '❌ Usa este comando dentro de un ticket.', flags: MessageFlags.Ephemeral });
  await cargarConfig().catch(() => {});
  if (!esStaff(i.member, d.tipo)) return i.reply({ content: '❌ Solo el personal que atiende el ticket puede hacerlo.', flags: MessageFlags.Ephemeral });
  const u = i.options.getUser('usuario', true);
  if (i.options.getSubcommand() === 'añadir') {
    await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`➕ ${u} añadido al ticket por ${i.user}.`)] });
  }
  if (u.id === d.user) return i.reply({ content: '❌ No puedes sacar a quien abrió el ticket.', flags: MessageFlags.Ephemeral });
  await i.channel.permissionOverwrites.delete(u.id).catch(() => {});
  return i.reply({ embeds: [new EmbedBuilder().setColor(0xe67e22).setDescription(`➖ ${u} sacado del ticket por ${i.user}.`)] });
}
