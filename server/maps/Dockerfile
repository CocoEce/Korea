FROM node:24-bookworm-slim
WORKDIR /app/server/maps
COPY server/maps/package.json server/maps/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY server/maps/*.mjs ./
COPY shared/maps-csv.mjs /app/shared/maps-csv.mjs
USER node
ENV NODE_ENV=production PORT=8080 MAPS_DEPLOYMENT_APPROVED=no MAPS_PAID_CALLS_APPROVED=no
EXPOSE 8080
CMD ["node", "server.mjs"]
