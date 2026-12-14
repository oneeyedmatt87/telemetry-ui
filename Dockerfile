FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
ENV VITE_TELEMETRY_API_URL=/api
RUN npm run build

FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY telemetry-proxy.conf /etc/nginx/telemetry-proxy.conf
COPY --from=build /app/dist /usr/share/nginx/html
