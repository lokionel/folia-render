FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /build
RUN git clone --depth 1 https://github.com/chthollyphile/folia-major.git folia
WORKDIR /build/folia
RUN npm install --no-audit --no-fund
COPY migu-web.mjs ./public/migu/web.mjs
ENV VITE_QQ_API_BASE=/api/qq
ENV VITE_KUGOU_API_BASE=/kugou
ENV VITE_FOLIA_WEB_SOURCES=[{"module":"/migu/web.mjs","apiBase":"/api/migu"}]
RUN npm run build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
RUN git clone --depth 1 https://github.com/MakcRe/KuGouMusicApi.git kugou && cd kugou && npm install --no-audit --no-fund
COPY server.mjs migu.mjs ./
RUN cp -r /build/folia/dist /app/dist && rm -rf /build
ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "cd /app/kugou && platform=lite PORT=3001 node app.js & cd /app && node server.mjs"]
