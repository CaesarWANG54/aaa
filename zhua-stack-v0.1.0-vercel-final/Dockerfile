FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY database ./database
COPY docs ./docs
COPY public ./public
COPY tools ./tools
COPY db.js server.js README.md ./

RUN mkdir -p data/git data/backups data/exports data/trash \
  && chown -R node:node /app

USER node

ENV HOST=0.0.0.0
ENV PORT=5177
ENV ZHUA_DATA_DIR=/app/data

EXPOSE 5177

CMD ["npm", "start"]
