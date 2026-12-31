# Stage 1: build the app
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: serve the built files. Routes are hashes, so no fallback rule is needed.
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
RUN sed -i -e 's/listen \+80;/listen 4173;/' -e 's/listen \+\[::\]:80;/listen [::]:4173;/' /etc/nginx/conf.d/default.conf
EXPOSE 4173
