FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runtime
RUN groupadd --gid 10001 esskompass && useradd --uid 10001 --gid 10001 --no-create-home esskompass
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 APP_DATA_DIR=/data APP_MIGRATIONS_DIR=/app/drizzle
COPY --from=build --chown=10001:10001 /app/.next/standalone ./
COPY --from=build --chown=10001:10001 /app/.next/static ./.next/static
COPY --from=build --chown=10001:10001 /app/public ./public
COPY --from=build --chown=10001:10001 /app/drizzle ./drizzle
COPY --from=build --chown=10001:10001 /app/server ./server
COPY --from=build --chown=10001:10001 /app/LICENSE /app/NOTICE ./
# Ein neues Docker-Volume übernimmt Inhalt und Besitzer dieses Ordners.
RUN mkdir /data && chown 10001:10001 /data
USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
