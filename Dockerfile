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
# Para la web: DOJ_WEB_API, DOJ_WEB_TOKEN, DOJ_PANEL_URL
CMD ["node", "bot.mjs"]
