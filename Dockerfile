FROM node:20-alpine
WORKDIR /app
COPY . .
RUN node scripts/gen-static.mjs && mkdir -p /app/data/lineup /data && chown -R node:node /app/data/lineup /data
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 DATA_DIR=/data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=20s CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "api/server.mjs"]
