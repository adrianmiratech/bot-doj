# DOJ | Siega Community · Bot de Discord

Bot del servidor de Discord **DOJ | Siega Community** (Node 20+ y discord.js 14). Trabaja junto a la web PHP del DOJ (repositorio `adrianmiratech/doj`, carpeta `siega-web/`).

## Puesta en marcha

```bash
cd bot
npm install
cp web.env.example web.env   # dirección de la API de la web y clave del bot (Panel de mando › Ajustes)
DOJ_ENV=/ruta/a/datos.env node bot.mjs
```

`datos.env` (no se sube) lleva `DISCORD_TOKEN`, `CLIENT_ID` y `GUILD_ID`. `ids.json` tiene los IDs de los roles y canales que creó `setup.mjs`.

## Qué hace

- **Personal:** `/contratar`, `/ascender`, `/degradar`, `/despedir` y `/sancionar`, con logs y acceso al panel web.
- **Sincronización con la web:** rangos, suspensiones y bajas en los dos sentidos. Los avisos de la web se recogen de una cola cada 10 s.
- **Oposiciones:** menú y formulario en 🎓・oposiciones-doj; se gestionan desde la web.
- **Tickets:** menú en 🎫・abrir-ticket y botón en cada canal de solicitudes. Cada ticket abre un canal privado en 🎫 TICKETS. Al cerrarlo, la conversación se guarda en la web. Los tipos de ticket se configuran en la web.
- **Anuncios:** 📌・anuncios-internos se refleja en la web (Anuncios), y desde allí se puede publicar.
- **Logs:** mensajes, roles, canales, voz, moderación, invitaciones y servidor.
- **Bienvenida:** mensaje y rol Ciudadano a quien entra.

Scripts de un solo uso en la raíz: `setup.mjs` (crea roles y canales), `mensajes.mjs` y `acceso-staff.mjs`.
