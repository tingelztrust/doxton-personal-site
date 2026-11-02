FROM node:22.23.4-bookworm-slim AS dependencies
RUN apt-get update && apt-get install -y --no-install-recommends python3 openssh-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/cms/package.json ./apps/cms/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci --no-audit --no-fund && npm cache clean --force
FROM dependencies AS build
COPY packages ./packages
COPY apps/cms ./apps/cms
ENV NEXT_TELEMETRY_DISABLED=1 ASTRO_TELEMETRY_DISABLED=1 NODE_ENV=production
RUN export PAYLOAD_SECRET="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("hex"))')"; npm run generate:importmap -w @personal-site/cms && npm run generate:types -w @personal-site/cms && (cd apps/cms && ../../node_modules/.bin/tsc --noEmit --incremental false) && npm run build -w @personal-site/cms && node -e 'require("fs").rmSync("apps/cms/.next/cache",{recursive:true,force:true})'
COPY --chown=node:node apps/web ./apps/web
COPY services ./services
COPY scripts/init.ts ./scripts/init.ts
COPY tests/ui-bootstrap.integration.mjs ./tests/ui-bootstrap.integration.mjs
RUN node --import=tsx/esm tests/ui-bootstrap.integration.mjs
RUN chown -R node:node /app/apps/web /app/apps/cms/.next
USER node
CMD ["python3","/app/services/publisher/worker.py"]
