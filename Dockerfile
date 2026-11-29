# ---------- Build do front (Vite) ----------
FROM node:26-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# O Vite grava estas variáveis no JavaScript durante o build (o .env não entra na imagem).
# "/" = API no mesmo endereço do front; o Nginx abaixo repassa /api ao back-end.
ARG VITE_API_URL=/
ARG VITE_USE_MOCKS=
ENV VITE_API_URL=$VITE_API_URL \
    VITE_USE_MOCKS=$VITE_USE_MOCKS

RUN npm run build

# ---------- Servidor (Nginx) ----------
FROM nginx:stable-alpine3.24

# Para onde o Nginx repassa /api. Pode ser trocado no "docker run -e" ou no docker-compose.
ENV API_UPSTREAM=http://host.docker.internal:8080

RUN rm /etc/nginx/conf.d/default.conf

COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
