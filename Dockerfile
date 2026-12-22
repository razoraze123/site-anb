# Image de base Debian (glibc requis par workerd / Miniflare dans Wrangler 4 —
# ne pas utiliser Alpine/musl qui est incompatible avec le binaire workerd).
FROM node:22-bookworm-slim AS base

WORKDIR /app

# Empêche Wrangler/Astro de lancer des invites interactives ou de la télémétrie,
# et force la résolution IPv4 en priorité pour que le serveur de prerender
# Cloudflare (@astrojs/cloudflare) et fetch('http://localhost:...') écoutent
# et se connectent sur la même interface 127.0.0.1 dans Docker.
ENV WRANGLER_SEND_METRICS=false \
    ASTRO_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS="--dns-result-order=ipv4first"

COPY package.json package-lock.json ./
RUN npm ci

# --- Cible développement (Astro dev + émulation Cloudflare D1/R2/KV locale) ---
FROM base AS dev

ENV NODE_ENV=development \
    CHOKIDAR_USEPOLLING=true

EXPOSE 4321

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "4321"]

# --- Cible preview / production locale (build Astro + Wrangler dev) ---
FROM base AS prod

COPY . .
RUN npm run build

EXPOSE 8787

CMD ["npx", "wrangler", "dev", "--local", "--ip", "0.0.0.0", "--port", "8787", "--live-reload=false"]
