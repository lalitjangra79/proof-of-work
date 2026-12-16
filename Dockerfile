FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM dependencies AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM dependencies AS web
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY next.config.ts tsconfig.json ./
USER node
EXPOSE 3000

FROM dependencies AS service
RUN apk add --no-cache docker-cli
COPY tsconfig.json ./
COPY lib ./lib
COPY db ./db
COPY worker ./worker
