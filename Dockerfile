# Višefazni build – produkcijski standalone Next.js server.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Sve rute su dinamičke; build samo čita konfiguraciju ruta, ne povezuje se
# na bazu. Placeholder sprečava da modul baze odbije učitavanje bez tajni.
# Vrednost postoji SAMO u builder fazi i ne prenosi se u finalnu sliku.
ENV DATABASE_URL=postgres://build:build@127.0.0.1:5432/build
RUN npm run build

# Jednokratni kontejner za migracije (ima tsx i drizzle-kit iz dev zavisnosti).
# Ne zavisi od produkcijskog build-a, pa je znatno brži.
FROM deps AS migrator
WORKDIR /app
COPY . .
ENV NODE_ENV=production
CMD ["npm", "run", "db:migrate"]

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
RUN groupadd -r nodeapp && useradd -r -g nodeapp nodeapp \
  && mkdir -p .next static public data && chown -R nodeapp:nodeapp /app
COPY --from=builder --chown=nodeapp:nodeapp /app/.next/standalone ./
COPY --from=builder --chown=nodeapp:nodeapp /app/.next/static ./.next/static
COPY --from=builder --chown=nodeapp:nodeapp /app/public ./public
COPY --from=builder --chown=nodeapp:nodeapp /app/data ./data
USER nodeapp
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/manifest.webmanifest').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
