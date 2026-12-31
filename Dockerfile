# 断界 BreachLab · 单容器镜像（控制台 8400 + 漏洞靶场 8401）
# Alpine 自带 BusyBox ping（命令注入关卡使用）与 ca-certificates（出站 HTTPS）。
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=8400 \
    TARGET_PORT=8401 \
    BIND_HOST=0.0.0.0 \
    BREACHLAB_PROGRESS=/app/state/progress.json

WORKDIR /app

# Python 运行时与 requests：供 Python 教学模块的脚本工坊在容器内直接运行脚本。
RUN apk add --no-cache python3 py3-pip

# 运行时没有 npm 依赖；devDependencies（playwright-core）不会安装进镜像
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node . .
# 只持久化学习进度与用户状态目录；镜像内的 /app/data 保持为只读源码数据（labs/projects/tools）。
RUN pip3 install --no-cache-dir --break-system-packages -r scripts/python/requirements.txt \
    && mkdir -p /app/state /app/labs/target/uploads \
    && chown -R node:node /app/state /app/labs/target/uploads

USER node

EXPOSE 8400 8401
VOLUME ["/app/state"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8400) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
