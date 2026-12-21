FROM node:24-bookworm-slim AS build
WORKDIR /opt/tegebaban
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /opt/tegebaban
COPY --from=build /opt/tegebaban/package*.json ./
COPY --from=build /opt/tegebaban/node_modules ./node_modules
COPY --from=build /opt/tegebaban/apps/api ./apps/api
COPY --from=build /opt/tegebaban/apps/web/dist ./apps/web/dist
COPY --from=build /opt/tegebaban/packages ./packages
COPY --from=build /opt/tegebaban/database/*.sql ./database/
RUN mkdir /var/lib/tegebaban && chown node:node /var/lib/tegebaban
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4180 DB_PATH=/var/lib/tegebaban/app.sqlite
USER node
EXPOSE 4180
CMD ["node","--import","tsx","apps/api/index.ts"]
