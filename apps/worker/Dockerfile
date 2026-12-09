FROM node:20-alpine
WORKDIR /app
COPY apps/worker/package*.json ./
RUN npm install
COPY apps/api/prisma ./prisma
ENV DATABASE_URL="postgresql://unused:unused@localhost:5432/unused"
RUN npm install @prisma/client@^6.2.1 prisma@^6.2.1 && npx prisma generate --schema=./prisma/schema.prisma
COPY apps/worker/tsconfig.json ./
COPY apps/worker/src ./src
RUN npm run build && chown -R node:node /app
ENV NODE_ENV=production
USER node
HEALTHCHECK --interval=20s --timeout=4s --retries=3 CMD node -e "const r=new (require('ioredis'))(process.env.REDIS_URL);r.ping().then(()=>r.quit()).catch(()=>process.exit(1))"
CMD ["node","dist/index.js"]
