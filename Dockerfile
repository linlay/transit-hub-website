ARG NODE_IMAGE=node:22
ARG NGINX_IMAGE=nginx:1.25-alpine
FROM ${NODE_IMAGE} AS builder

WORKDIR /app

COPY package.json package-lock.json ./
ARG NPM_REGISTRY=https://registry.npmjs.org
RUN npm ci --registry="$NPM_REGISTRY" --no-audit --no-fund

COPY . .
RUN npm run build

FROM ${NGINX_IMAGE}

ENV VITE_BASE_URL=/
ENV VITE_API_BASE_URL=

COPY scripts/prepare-nginx.sh /docker-entrypoint.d/40-prepare-transit-hub.sh
COPY --from=builder /app/dist /tmp/dist
RUN chmod +x /docker-entrypoint.d/40-prepare-transit-hub.sh

EXPOSE 80
