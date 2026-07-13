FROM oven/bun:1.3.13-alpine AS install
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1.3.13-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=install /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

USER bun
EXPOSE 8080
CMD ["bun", "run", "start"]
