# nav-item 一键部署（Pages + Worker）

## 1) GitHub Secrets
在 GitHub 仓库 Settings -> Secrets -> Actions 添加：
- CF_API_TOKEN
- CF_ACCOUNT_ID

## 2) Cloudflare 创建 Pages 项目
项目名必须是：nav-item

## 3) 创建 KV（必须）
Cloudflare Dashboard -> Workers & Pages -> KV -> Create namespace
例如：NAV_ITEM_KV

把 KV 的 id 填进 `worker/wrangler.toml` 的 kv_namespaces.id

## 4) 初始化密码（本地 Termux）
进入 worker：
  cd worker

安装 wrangler：
  npm i -g wrangler

登录（或用 token）：
  wrangler whoami

生成密码 hash：
  node init-password.js

把输出的 hash 写入 KV（把 HASH 替换成生成的那一行）：
  wrangler kv:key put --binding NAV_KV password_hash "HASH"

可选：初始化 items：
  wrangler kv:key put --binding NAV_KV items_json "$(cat ../pages/data.json)"

## 5) 绑定路由
推荐方式：
- Pages 负责静态资源
- Worker 只处理 /api/*
在 Cloudflare Pages -> Functions/Routes 设置：
/api/* 走 Worker（或用 Pages Functions 方式迁移）

