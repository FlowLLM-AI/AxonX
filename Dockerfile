FROM node:22-bookworm-slim AS studio
WORKDIR /build/studio
COPY studio/package.json studio/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY studio/ ./
RUN npm run build

FROM python:3.12-slim-bookworm AS builder
WORKDIR /build
COPY pyproject.toml README.md LICENSE ./
COPY axonx/ axonx/
COPY --from=studio /build/axonx/static axonx/static
RUN --mount=type=cache,target=/root/.cache/pip \
    python -m venv /opt/venv \
    && /opt/venv/bin/pip install . \
    && /opt/venv/bin/pip check

FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
RUN useradd --create-home --home-dir /app --uid 1000 app \
    && install -d -o app -g app /app/.axonx
COPY --from=builder /opt/venv /opt/venv
WORKDIR /app
USER app
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s \
    CMD ["axonx", "health_check", "--url", "http://127.0.0.1:8081"]
CMD ["axonx", "start", "config=studio", "service.host=0.0.0.0"]
