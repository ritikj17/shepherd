FROM node:22-bookworm-slim AS build
WORKDIR /srv
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
ARG NEXT_PUBLIC_DEMO_MODE=true
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_USE_MOCK_API=false NEXT_PUBLIC_PARTNER_PORTAL_ENABLED=true
RUN npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /srv /srv
USER node
EXPOSE 3000
CMD ["npm","start","--","-H","0.0.0.0"]
