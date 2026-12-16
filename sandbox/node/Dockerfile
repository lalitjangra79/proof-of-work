FROM node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070
WORKDIR /engine
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY inspect.cjs execute.cjs ./
USER 65532:65532
ENTRYPOINT ["/usr/bin/timeout", "--kill-after=1s", "5s", "node", "--no-warnings", "--experimental-vm-modules", "--permission", "--allow-fs-read=/engine", "--max-old-space-size=64"]
