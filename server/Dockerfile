# Civic Reporter API
FROM node:20-alpine

WORKDIR /app

# Install production dependencies only (lockfile for reproducible builds)
COPY package*.json ./
RUN npm ci --omit=dev

# App source
COPY . .

ENV NODE_ENV=production
EXPOSE 5000

CMD ["node", "server.js"]
