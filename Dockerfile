# Сервер Эгодипломатии для интернета (Render, Railway, Fly.io, свой VPS): docker build -t ego . && docker run -p 3000:3000 -v ego-data:/app/server/data ego
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --silent
COPY . .
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server/server.js"]
