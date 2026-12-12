FROM node:22-slim

# Install system libraries for headless browser, FFmpeg, and TrueType fonts
RUN apt-get update && apt-get install -y \
    libnss3 \
    libdbus-1-3 \
    libatk1.0-0 \
    libgbm-dev \
    libasound2 \
    libxrandr2 \
    libxkbcommon-dev \
    libxfixes3 \
    libxcomposite1 \
    libxdamage1 \
    libatk-bridge2.0-0 \
    libpango-1.0-0 \
    libcairo2 \
    libcups2 \
    ffmpeg \
    fonts-noto-color-emoji \
    fonts-freefont-ttf \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV PORT=4000

WORKDIR /app

# Copy package manifests & install
COPY package*.json ./
RUN npm ci --include=dev
COPY dashboard/package*.json ./dashboard/
RUN npm --prefix dashboard ci
COPY admin/web/package*.json ./admin/web/
RUN npm --prefix admin/web ci

# Pre-download and cache Remotion headless browser binary at build time
RUN node -e "require('@remotion/renderer').ensureBrowser().then(r => console.log('✔ [Build] Browser ensured:', r))"

# Copy codebase
COPY . .
RUN npm --prefix dashboard run build && npm --prefix admin/web run build

# Create media directories
RUN mkdir -p /app/media/tmp /app/media/runs /app/media/sessions

ENV NODE_ENV=production
ENV TMPDIR=/app/media/tmp

# Expose API port
EXPOSE 4000

# Start the API (serves the dashboard and renders reels)
CMD ["npm", "start"]
