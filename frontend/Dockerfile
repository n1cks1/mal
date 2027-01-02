FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts worker.js ./
COPY public/ public/
COPY src/ src/
ARG MAL_RELEASE_VERSION=""
RUN MAL_RELEASE_VERSION="$MAL_RELEASE_VERSION" npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/ /srv/
