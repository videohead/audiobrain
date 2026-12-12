# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS build

COPY --from=brain-control . /brain-control
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG AUDIOBRAIN_BASE_PATH=/audiobrain/
ARG AUDIOBRAIN_COMMIT
ARG LLM_BASE_URL=
ARG LLM_API_KEY=
ARG LLM_MODEL=
ENV AUDIOBRAIN_BASE_PATH=${AUDIOBRAIN_BASE_PATH}
ENV AUDIOBRAIN_COMMIT=${AUDIOBRAIN_COMMIT}
ENV LLM_BASE_URL=${LLM_BASE_URL}
ENV LLM_API_KEY=${LLM_API_KEY}
ENV LLM_MODEL=${LLM_MODEL}
RUN npm run build

FROM nginx:1.27.5-alpine

ARG AUDIOBRAIN_COMMIT
ENV AUDIOBRAIN_COMMIT=${AUDIOBRAIN_COMMIT}
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY --chmod=755 deploy/healthcheck.sh /usr/local/bin/audiobrain-healthcheck
COPY --from=build --chown=nginx:nginx /app/dist/ /usr/share/nginx/html/

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=6 \
  CMD ["/usr/local/bin/audiobrain-healthcheck"]
