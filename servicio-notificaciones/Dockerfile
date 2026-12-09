FROM oven/bun:1
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY . .
# El servicio corre con el usuario sin privilegios de la imagen
USER bun
EXPOSE 3000
CMD ["bun", "run", "index.ts"]
