FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN adduser -D app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Migrations run when the server starts (src/instrumentation.ts).
COPY --from=build /app/drizzle ./drizzle
# The only places the server writes: its caches.
RUN mkdir -p .next/cache .next/server/route-cache && chown app .next/cache .next/server/route-cache
USER app
EXPOSE 3000
CMD ["node", "server.js"]
