# 断界 BreachLab · 单容器镜像（控制台 8400 + 漏洞靶场 8401）
FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    PORT=8400 \
    TARGET_PORT=8401 \
    BIND_HOST=0.0.0.0

# 命令注入关卡使用 ping；ca-certificates 供需要出站 HTTPS 的扩展场景使用
RUN apt-get update \
    && apt-get install -y --no-install-recommends iputils-ping ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 运行时没有 npm 依赖；devDependencies（playwright-core）不会安装进镜像
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node . .
RUN mkdir -p /app/data /app/labs/target/uploads \
    && chown -R node:node /app/data /app/labs/target/uploads

USER node

EXPOSE 8400 8401
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8400) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
