FROM node:24.12.0-slim AS build
WORKDIR /app

COPY package.json ./
RUN npm install --no-package-lock

COPY . .
ARG VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=""
ENV VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}

RUN npm run lint && npm run build

FROM node:24.12.0-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --no-package-lock

COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=build /app/dist ./dist

EXPOSE 8080
CMD ["npm", "run", "start"]
