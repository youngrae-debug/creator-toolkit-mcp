# Creator Toolkit MCP — local (stdio) server image
# Build:  docker build -t creator-toolkit-mcp .
# Run:    docker run -i --rm creator-toolkit-mcp
# The server speaks MCP over stdio by default. Set PORT only if you
# want the Streamable HTTP transport instead (POST /mcp, GET /health).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
ENTRYPOINT ["node", "dist/index.js"]
