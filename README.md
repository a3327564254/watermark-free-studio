# 无水印下载 · Watermark-Free Studio

抖音 / 小红书分享链接 → 无水印视频、图集原图、文案。Next.js 15 + React 19 + Tailwind v4，纯 API 路由实现，不接第三方解析服务。

## 本地跑

```bash
pnpm install
pnpm dev          # http://localhost:3210
pnpm build && pnpm start   # 生产模式
```

## 接口

| 路径 | 作用 |
| --- | --- |
| `POST /api/parse` | 传 `{ url }`，返回统一媒体结构 |
| `GET /api/stream?t=...` | 签名代理，透传 Range，媒体走这里才不会被 CDN 403 |
| `GET /api/diag?url=...` | 诊断：把上游原始字段结构打出来，查「图片没地址」这类问题 |

## 部署

这个项目有 3 个 API 路由，**不能纯静态托管**（GitHub Pages / 纯静态 Netlify 都不行），必须有 Node 运行时。

### 选项 A：Vercel（最省事）

1. 把仓库推到 GitHub
2. vercel.com → Add New Project → 选这个仓库 → Deploy（自动识别 Next.js）
3. 免费版 100 GB 带宽/月，约等于 7 万次抖音视频下载

注意：`/api/stream` 会转发媒体流，所有视频/图片流量都算你的带宽。

### 选项 B：自己的服务器（Docker）

```bash
docker build -t wf-studio .
docker run -d -p 3000:3000 --name wf-studio wf-studio
```

前面挂 Nginx / Caddy 做 HTTPS，反代到 3000 即可。

### 选项 C：Cloudflare Workers

需要 `@opennextjs/cloudflare` 适配；CF 出网带宽不计费，适合这种代理转发的场景。

## 已知限制

- 直链有时效（几小时到十几小时），别当永久地址
- 小红书图片必须走服务器代理（CDN 校验 Referer，浏览器伪造不了）
- 抖音视频理论可直连（不带 Referer 返回 200），但浏览器里会被 CDN 拒，目前仍走代理
- 实况（Live Photo）拆成「一张 jpg + 一段 mp4」，iOS 需要第三方工具合成

## 第三方组件

- `components/leibox/*` 来自 [LeiBox](https://leibox.pantoria.cn)：`ai-generating`、`tactile-push-button`，保留原始许可与署名
- 动画：`motion` 15

## 免责

只解析用户自己能看到的公开内容；请勿搬运他人作品牟利。
