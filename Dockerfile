FROM node:20-alpine
WORKDIR /app
COPY server.js seed.json ./
COPY public ./public
ENV PORT=3000 DATA_DIR=/data
RUN mkdir -p /data
EXPOSE 3000
CMD ["node", "server.js"]
