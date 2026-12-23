FROM node:24-slim
WORKDIR /app
COPY shared ./shared
COPY server/maps-resolver ./server/maps-resolver
ENV NODE_ENV=production
ENV PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server/maps-resolver/server.mjs"]
