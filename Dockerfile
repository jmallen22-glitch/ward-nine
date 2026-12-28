FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY public ./public
RUN mkdir -p data && chown node data
ENV NODE_ENV=production PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server/server.js"]
