# Bot de Discord DOJ | Siega Community (Northflank, Docker…)
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY ids.json ./
COPY bot/package*.json ./bot/
RUN cd bot && npm ci --omit=dev
COPY bot/ ./bot/
WORKDIR /app/bot
# Variables obligatorias: DISCORD_TOKEN, CLIENT_ID, GUILD_ID
# Para la web: DOJ_WEB_TOKEN (DOJ_WEB_API y DOJ_PANEL_URL apuntan por defecto a https://doj-iota.vercel.app)
# Modo sin web: lo pendiente se guarda en bot/datos/ (si se borra al redesplegar, solo se pierde lo no entregado)
CMD ["node", "bot.mjs"]
