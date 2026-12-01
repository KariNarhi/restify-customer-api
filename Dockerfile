FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# Install dependencies first, so that this layer is cached until they change
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# No build step: Node runs the TypeScript files directly
COPY . .

# Don't run as root
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

# Started without npm, so that stop signals reach the app
CMD ["node", "index.ts"]
