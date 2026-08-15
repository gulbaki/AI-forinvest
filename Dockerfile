FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV UV_CACHE_DIR=/opt/uv-cache
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pip git ca-certificates \
  && pip3 install --no-cache-dir --break-system-packages uv==0.7.15 \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

# Cache the pinned Yahoo Finance MCP environment in the image so the first
# market request does not have to download and build Python dependencies.
RUN uvx --with 'mcp<2' \
    --from 'git+https://github.com/Alex2Yang97/yahoo-finance-mcp@241e52316729474cabfb3e338a74c0e6ad4b25e0' \
    yahoo-finance-mcp --help \
  && chown -R node:node /opt/uv-cache

COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY --chown=node:node data ./data
COPY public ./public

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
