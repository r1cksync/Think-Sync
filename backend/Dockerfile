FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY shared/package.json shared/
RUN npm ci --omit=dev --workspaces --include-workspace-root || npm install --omit=dev

FROM node:20-alpine AS build
WORKDIR /app
COPY . .
RUN npm install
RUN npm --workspace shared run build
RUN npm --workspace backend run build
RUN npx --workspace backend prisma generate

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/shared ./shared
COPY --from=build /app/backend ./backend
EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
