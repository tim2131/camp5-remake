# syntax=docker/dockerfile:1
# 多階段建置：先建置 React 前端，最後的映像只留 API 執行需要的檔案

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY apps/web apps/web
RUN npm run build

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# 只安裝 API 執行期需要的套件
RUN npm ci --omit=dev -w api --include-workspace-root=false

FROM node:22-alpine
ENV NODE_ENV=production PORT=3002 WEB_DIST=/app/web
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY apps/api/package.json ./package.json
COPY apps/api/src ./src
COPY --from=build /app/apps/web/dist ./web
# 不用 root 執行
USER node
EXPOSE 3002
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
CMD ["node", "src/server.js"]
