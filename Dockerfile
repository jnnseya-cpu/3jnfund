# 3JN Fund: one Dockerfile, two images.
#   docker build --target backend -t jnfund-backend .
#   docker build --target web     -t jnfund-web .
# See docker-compose.yml to run both with a database, and docs/DEPLOYMENT.md.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/backend/package.json packages/backend/
COPY packages/shared/package.json packages/shared/
RUN npm ci --include=dev --no-audit --no-fund

FROM deps AS build
COPY . .
# NEXT_PUBLIC_* values are built into the web pages.
ARG NEXT_PUBLIC_BASE_URL=http://localhost:3000
ENV NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL
RUN npm run build:backend && npm run build:web

# Backend: API service. Applies database migrations, then starts.
FROM node:22-bookworm-slim AS backend
ENV NODE_ENV=production PORT=4000 HOST=0.0.0.0
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages ./packages
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npm run db:migrate && npm run start:backend"]

# Web: the website. Set BACKEND_URL to the backend's address.
FROM node:22-bookworm-slim AS web
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build --chown=node:node /app/apps/web ./apps/web
USER node
EXPOSE 3000
CMD ["npm", "run", "start:web"]
