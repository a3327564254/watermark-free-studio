# Watermark-Free Studio · 开发文档

> 短视频无水印解析站。Next.js 15 + React 19 + Tailwind v4，纯自建 API，不依赖任何第三方解析服务。
> 支持抖音、小红书（图文 / 视频 / 实况），预留快手、B 站扩展位。

---

## 一、核心原理：无水印是怎么来的

**一句话**：不是"抹掉水印"，是**根本不取带水印的那条流**。

平台给同一个视频准备了好几份文件：

| 流 | 在哪儿 | 带水印 |
|---|---|---|
| 分享页播放流（play_addr） | 网页端 / App 播放时拉的那条 | ❌ 无 |
| 多档码率流（bit_rate） | App 里"清晰度"切换用的 | ❌ 无 |
| 保存到相册流（download_addr） | 用户点"保存到相册"时下载的 | ✅ 有，烧在画面上 |

"保存到相册"那条是平台**预先用 ffmpeg 拼好水印再转码**的产物，水印是像素级烧录，逆向抹除基本不可能干净。
但播放流和码率流是原始转码产物，**水印只在前端用 CSS/图层叠上去**，文件本身是干净的。

所以整个项目的技术核心只有一句：**拿到 play_addr / bit_rate 里的 URL，别拿 download_addr 的。**

### 1.1 抖音

**接口**：`https://www.iesdouyin.com/web/api/v2/aweme/iteminfo/?item_ids={aweme_id}`

- 这个接口**免签名、免 Cookie**，是目前最稳的一条路。
- `aweme_id` 从分享链接里抠：`v.douyin.com/xxxx` 先 302 到 `www.douyin.com/video/{id}`，或者直接从分享文案里的 19 位数字拿。

**返回结构里真正要的三个字段**：

```
aweme_detail.video.play_addr.url_list[0]      → 主播放流（无水印）
aweme_detail.video.bit_rate[].play_addr.url_list[0]  → 各档码率（无水印）
aweme_detail.video.download_addr.url_list[0]  → ❌ 带水印，永远不用
```

**两个必须处理的坑**：

1. **`play_addr` 里带 `playwm`**。某些版本下发的 `play_addr` 实际是 `https://aweme.snssdk.com/aweme/v1/playwm/?video_id=...`，把 `playwm` 改成 `play` 就切到无水印源：
   ```ts
   url.replace('/playwm/', '/play/')
   ```
2. **`duration` 是毫秒**。实测 `148371`，直接当秒用会显示成 41 小时。要 `/1000` 取整。

**原画（1080p）怎么拿**：`play_addr` 默认给的是 720p。要 1080p 得用 `video_id` 拼：

```
https://aweme.snssdk.com/aweme/v1/play/?video_id={vid}&ratio=1080p&line=0
```

命中就 302 到真正的 1080p mp4，没命中会回落。所以实现里优先 `ratio=1080p`，拿到的 `Location` 跟 `play_addr` 比对，不一样才用。

**实测数据**（`douyin.com/video/7411093615197359414`）：

```
耗时 194–221ms
码率档位 8 档
峰值 773765 kbps / 720P / 1280×720 / 横屏
duration 148371ms → 显示 2:28
```

### 1.2 小红书

小红书比抖音麻烦，因为**没有公开 API**，只能抓 SSR 页面。

**第一步：短链展开。**
`xhslink.cn` 和 `xhslink.com` 都会 302：

```
https://xhslink.cn/o/A0mSzFJK8FP
  → 302 → https://www.xiaohongshu.com/discovery/item/{24位hex}?xsec_token=xxx&xsec_source=...
```

**注意 `xsec_token`**。2024 下半年起小红书给笔记加了访问令牌，**没有 `xsec_token` 的裸链接一律打不开**：

```
https://www.xiaohongshu.com/explore/6ac7701f000000001800508c
  → NOT_FOUND「链接里的 xsec_token 失效或已过期」
```

所以必须让用户**从 App 里复制完整分享文案**，短链里自带 token。这是产品层面必须告知用户的一件事。

**第二步：抓 SSR。**
带上手机 UA 请求 `https://www.xiaohongshu.com/discovery/item/{id}?xsec_token=...`，页面里有一个

```html
<script>window.__INITIAL_STATE__ = {...}</script>
```

里面有完整的 `note` 对象。解析它：

```ts
const m = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{.+?\})\s*<\/script>/s);
// 小红书会把 undefined 直接写成裸 undefined，JSON.parse 会炸，先替换成 null
const json = JSON.parse(m[1].replace(/\bundefined\b/g, 'null'));
const note = json.note.noteDetailMap[json.note.currentNoteId].note;
```

**第三步：图片去缩放参数。** 这是全项目最反直觉的一处。

小红书图片 URL 有两种域名：

```
https://sns-webpic-qc.xhscdn.com/.../xxx.jpg?imageView2/2/w/1080/format/jpg
https://sns-img-qc.xhscdn.com/notes_pre_post/{id}!h5_1080jpg
```

- **`webpic` 域名 + 任何 `imageView2` 参数 → 直接 403**。不是参数值不对，是这套域名加了防盗链。
- **`sns-img-qc.xhscdn.com/notes_pre_post/{id}` 不加任何后缀 → 返回原始图**。

实测同一张图：

```
无后缀            → HTTP 200, image/jpeg, 461265 字节  ← 原始图
{id}!h5_1080jpg   → HTTP 200, image/jpeg,  75095 字节  ← 压缩版
```

所以正确做法是**换域名 + 去后缀**，而不是改参数：

```ts
const bare = url.split('!')[0].split('?')[0];   // 去掉 !h5_1080jpg 与 query
const base = `https://sns-img-qc.xhscdn.com/${extractPath(bare)}`;
url      = `${base}!h5_1080jpg`;   // 预览/快下用 1080
original = base;                   // "下载原图" 用这个
```

顺手澄清一个流传很广的错误说法：**`notes_pre_post` 返回的不是 HEIC，是标准 JPEG**（魔数 `ffd8ffe0`）。早期很多解析器把它当 HEIC 处理，导致下载下来打不开。

**实况照片（Live Photo）**：`imageList[].video` 或 `livePhoto` 字段里有 `masterUrl`，是一段 720p mp4，单独给出。

**视频笔记**：`note.video`，取 `media.stream.h264[].masterUrl`，按 `width` 降序排，第一个就是最高清的。

### 1.3 为什么所有媒体都必须走代理

拿到直链后**不能直接给浏览器**，两个原因：

1. **Referer / UA 校验**。`aweme.snssdk.com`、`xhscdn.com` 都会校验请求来源。浏览器直接开 `<video src="直链">`，Referer 是 `localhost:3000`，直接 403。抖音对 UA 也有要求。
2. **前端拿不到直链的"干净版"**。抖音的 mp4 链接有效期几十分钟到几小时不等，图片链接也可能带时效参数。

所以架构是：

```
浏览器 ──> /api/stream?t={签名token} ──> 服务端注入 Referer/UA ──> 平台 CDN
```

`t` 是一个 HMAC 签名过的 base64 载荷：

```ts
{ url: "原始直链", referer: "https://www.douyin.com/", exp: 时间戳, dl?: "下载文件名" }
```

**为什么签名**：不签名的话 `/api/stream?url=任意地址` 就成了开放代理（SSRF + 被人白嫖流量）。签名 + 10 分钟 TTL + 验签用 `timingSafeEqual`，三件套齐活。

`stream` 路由要做的四件事：

1. 验签，过期返 401
2. 透传 `Range` 头（不然视频不能拖进度条）
3. 透传上游的 `Content-Type`、`Content-Length`、`Content-Range`、`Accept-Ranges`
4. 有 `dl` 字段时加 `Content-Disposition: attachment; filename*=UTF-8''{编码后的名字}`

---

## 二、架构与数据流

```
app/page.tsx                  首页（SSR 外壳）
  └─ ParserApp               客户端入口，管 loading / 结果 / 错误
       ├─ UrlForm            粘贴 + 抠链接 + 提交
       ├─ ResultSkeleton     加载骨架
       └─ ResultCard         结果卡
            ├─ VideoPreview  自绘播放器（不用原生 controls）
            ├─ MediaGrid     图集缩略条（受控）
            └─ DownloadBar   下载主按钮 + 码率下拉 + 复制直链

POST /api/parse   { url, refresh? }
  └─ extractUrl()        从整段分享文案里抠出第一个 http 链接
  └─ findParser(url)     遍历 PARSERS，按 detect() 认领
  └─ cache.get()         命中直接返回（TTL 10 分钟，key 含 refresh 时跳过）
  └─ parser.resolve()    短链展开 → { id, canonicalUrl, extra }
  └─ parser.fetchDetail()抓上游，返回原始 JSON
  └─ parser.detectRisk() 风控 / 私密 / 删除 判定
  └─ parser.normalize()  原始 JSON → UnifiedMedia（统一结构）
  └─ proxify()           所有媒体 URL → /api/stream?t=...
  └─ directLinks()       另外留一份未签名直链给"复制"
  └─ cache.set()

GET /api/stream?t=...    验签 → 注入头 → 转发 → 流式回传
```

**统一结构 `UnifiedMedia`** 是所有解析器的输出契约：

```ts
{
  platform, type, id, title, desc, cover, duration,
  author: { nickname, avatar, secUid, uid },
  music:  { title, url },
  media: {
    video:  { vid, original, main, backups[], gears[] },
    images: [{ url, original, live }]
  },
  stats:  { digg, comment, share, collect }
}
```

前端只认这个结构，不认平台。加平台不用改一行 UI。

---

## 三、API 契约

### `POST /api/parse`

请求：

```json
{ "url": "https://v.douyin.com/xxxx/", "refresh": false }
```

成功：

```json
{
  "ok": true,
  "platform": "douyin",
  "type": "video",
  "id": "7411093615197359414",
  "title": "…",
  "desc": "…",
  "cover": "/api/stream?t=…",
  "duration": 148,
  "author": { "nickname": "…", "avatar": "…", "secUid": "…", "uid": "…" },
  "music": { "title": "…", "url": "/api/stream?t=…" },
  "media": {
    "video": {
      "vid": "v0300fg1000…",
      "original": "/api/stream?t=…",
      "main": "/api/stream?t=…",
      "backups": ["/api/stream?t=…"],
      "gears": [{ "label": "720P", "bitrate": 773765, "width": 1280, "height": 720, "url": "/api/stream?t=…" }]
    },
    "images": [{ "url": null, "original": null, "live": null }]
  },
  "stats": { "digg": 4375, "comment": 24, "share": 151, "collect": 2606 },
  "cached": false,
  "elapsedMs": 217,
  "referer": "https://www.douyin.com/",
  "direct": {
    "main": "https://aweme.snssdk.com/…",
    "original": "https://aweme.snssdk.com/…",
    "gears": [{ "label": "720P", "url": "https://…" }],
    "images": ["https://sns-img-qc.xhscdn.com/…!h5_1080jpg"],
    "imageOriginals": ["https://sns-img-qc.xhscdn.com/…"],
    "cover": "https://…"
  }
}
```

失败：

```json
{ "ok": false, "code": "RISK_CONTROL", "message": "…", "retryAfter": 60 }
```

错误码：

| code | 含义 | 前端提示 |
|---|---|---|
| `BAD_REQUEST` | 链接格式不对 | 检查有没有粘全 |
| `UNSUPPORTED` | 平台没接 | 告诉我我加解析器 |
| `NOT_FOUND` | 不存在 / 已删 / token 过期 | 重新复制分享链接 |
| `PRIVATE` | 私密作品 | 接口拿不到 |
| `RISK_CONTROL` | 触发风控 | 等 1–2 分钟或配 Cookie |
| `UPSTREAM_ERROR` | 上游抖动 | 重试 |

### `GET /api/stream?t={token}`

- `200` 正常流，支持 `Range`
- `401` token 过期或被篡改
- `502` 上游挂了

---

## 四、目录结构

```
app/
  layout.tsx                根布局 + AuroraBackdrop
  page.tsx                  首页
  globals.css               Tailwind v4 主题 + 全局动画
  api/parse/route.ts        解析入口
  api/stream/route.ts       媒体代理（验签 + Range 透传）
components/
  glass/GlassPanel.tsx      玻璃卡（LeiBox 三档描边 + 可选顶边扫光）
  glass/AuroraBackdrop.tsx  极光背景（fixed + blur-3xl + drift 动画）
  parse/UrlForm.tsx         输入条
  parse/ParserApp.tsx       状态机
  parse/ResultCard.tsx      结果卡
  parse/ResultBits.tsx      PlatformChip / StatPill / ImageTile
  parse/MediaGrid.tsx       图集缩略条（受控）
  parse/VideoPreview.tsx    自绘播放器
  parse/DownloadBar.tsx     下载条
  parse/ResultSkeleton.tsx  骨架
  ui/CopyButton.tsx         复制（带 execCommand 兜底）
lib/
  types.ts                  UnifiedMedia / PlatformParser / ErrorCode
  parsers/index.ts          注册表 + findParser
  parsers/douyin.ts         抖音
  parsers/xhs.ts            小红书
  proxy.ts                  proxify / directLinks / guessExt
  sign.ts                   HMAC 签名（10 分钟 TTL）
  cache.ts                  进程内 LRU（500 条）
  http.ts                   fetch 封装（UA / Referer / 超时）
  errors.ts                 ParseError
  cn.ts                     类名合并
```

---

## 五、前端设计规范（LeiBox 视觉语言）

UI 参照 `leibox.pantoria.cn` 的玻璃拟态体系，数值全部本地化成 `app/globals.css` 的 `@theme` token，**不引入它的 npm 包**（它的组件是 canvas/WebGL 引擎渲染，与 React DOM 不兼容）。

### 5.1 面板层次

| 层 | 类 |
|---|---|
| 外层玻璃 | `bg-white/[0.045] backdrop-blur-xl backdrop-saturate-150` |
| 内件浅 | `bg-white/[0.025]` |
| 内件中 | `bg-white/[0.055]` |
| 高光块 | `bg-white/[0.16]` |

### 5.2 描边三档

```
常态   border-white/[0.12]
悬停   border-white/[0.22]
激活   border-white/[0.28] ~ border-white/[0.4]
```

### 5.3 圆角与字号

```
卡片      rounded-2xl  (16px)
内件      rounded-lg / rounded-xl
按钮      rounded-xl
h1        text-[34px] → md:text-[52px]  font-semibold  leading-[1.14]  tracking-[-0.025em]
h2        text-[15px]  font-medium     tracking-[-0.01em]
正文      text-[13px]  leading-relaxed text-white/42
小字      text-[11.5px] text-white/22
胶囊      rounded-full border border-white/[0.1] px-2.5 py-0.5 text-[11.5px]
```

### 5.4 三条硬规则（踩过坑的）

1. **Tailwind v4 不认非标准透明度**。`bg-white/92`、`text-white/52`、`bg-[#0b0b11]/96` 全部**不生成 CSS**，必须写 `bg-white/[0.92]`、`text-white/[0.52]`、`bg-[#0b0b11]/[0.96]`。
2. **极光背景必须 `z-0` 以上**。用 `-z-10` 会被 `body` 的背景色整层盖住，什么都看不见。
3. **绝对定位的图，父级必须有确定高度**。`aspect-[3/4]` 在 flex 子项里会被 stretch 影响，直接给 `h-[304px]` 最省事。

### 5.5 动效

- `beam` — 卡片顶边 1px 扫光，6s 循环（`.edge-beam::after`）
- `drift` — 极光团 24s 缓慢漂移
- `rise` — 结果卡入场 0.5s cubic-bezier
- `shimmer` — 图片加载占位
- 全部被 `prefers-reduced-motion: reduce` 一刀切掉

---

## 六、加一个新平台

只做四件事，UI 零改动：

```ts
// lib/parsers/kuaishou.ts
import type { PlatformParser, UnifiedMedia } from '../types';

export const kuaishouParser: PlatformParser = {
  platform: 'kuaishou',
  label: '快手',
  hosts: ['v.kuaishou.com', 'www.kuaishou.com'],
  referer: 'https://www.kuaishou.com/',

  // 1. 认领：域名匹配就行，宽松点没关系
  detect(url) {
    return /(^|\.)kuaishou\.com$/.test(url.hostname);
  },

  // 2. 展开：短链 302 拿到作品 ID
  async resolve(url) {
    const res = await fetch(url, { redirect: 'manual' });
    const loc = res.headers.get('location') ?? url;
    const id = loc.match(/short-video\/([\w-]+)/)?.[1] ?? '';
    return { id, canonicalUrl: loc };
  },

  // 3. 抓详情：返回平台原始 JSON，不要在这里改结构
  async fetchDetail(ctx, signal) {
    const res = await fetch(`https://www.kuaishou.com/short-video/${ctx.id}`, {
      headers: { 'User-Agent': MOBILE_UA, Referer: 'https://www.kuaishou.com/' },
      signal,
    });
    return extractInitialState(await res.text());
  },

  // 4. 归一化：平台 JSON → UnifiedMedia，前端只认这个
  normalize(raw): UnifiedMedia {
    return { /* … */ } as UnifiedMedia;
  },

  detectRisk(raw) {
    if (raw?.result === 2) return '作品不存在或已删除';
    return null;
  },
};
```

然后：

```ts
// lib/parsers/index.ts
import { kuaishouParser } from './kuaishou';
const PARSERS = [douyinParser, xhsParser, kuaishouParser];
```

前端「接入状态」那张卡片在 `app/page.tsx` 的 `STATS` 数组里改一行。

**不要做的事**：不要在 `normalize()` 里发网络请求（它应该是纯函数，方便测），不要在 `fetchDetail()` 里做 URL 代理（`proxify()` 统一处理）。

---

## 七、部署与配置

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
```

环境变量（`.env.local`）：

```bash
# 媒体代理签名密钥，生产必须换掉，否则谁都能伪造令牌白嫖带宽
STREAM_SIGN_SECRET=[换成 32 位以上的随机串]

# 可选：小红书风控时挂 Cookie
XHS_COOKIE=[web_session=…]

# 可选：抖音风控时挂 Cookie
DOUYIN_COOKIE=[ttwid=…; msToken=…]

# 可选：接 Redis 换掉进程内缓存
REDIS_URL=[redis://…]
```

**缓存**：进程内 LRU，500 条上限，TTL 10 分钟。前端有「跳过缓存重解析」按钮，走 `refresh: true`。

**安全注意**：

- `STREAM_SIGN_SECRET` 必须换。默认值写死在代码里，泄露等于开放代理。
- `/api/stream` 只转发签名过的 URL，不做域名白名单的话至少限制协议必须是 `https:`。
- 没有速率限制的话，建议在反代层加（`/api/parse` 每分钟 20 次/IP 够用）。

---

## 八、已知限制

| 限制 | 原因 | 缓解 |
|---|---|---|
| 小红书裸链接打不开 | 需要 `xsec_token` | 引导用户从 App 复制完整分享文案 |
| 小红书图片有时 403 | `webpic` 域名防盗链 | 已换 `sns-img-qc` + 去后缀 |
| 抖音 1080p 不总是命中 | `ratio=1080p` 接口对老作品可能回落 | 回落就用 `play_addr`，码率下拉里仍可选 |
| 抖音频繁请求会风控 | 无 Cookie 的匿名接口有频次限制 | 配 `DOUYIN_COOKIE`，或加缓存层 |
| 快手 / B 站未接 | — | 见第六节，四步 |
| 实况照片只能拿 720p | 平台只下发这一段 | 无解，平台限制 |
| 视频直链几小时后失效 | 平台签名带时效 | 页面内 10 分钟缓存；超时重新解析 |

---

## 九、实测记录

留档，方便回归时对拍。

**抖音** `douyin.com/video/7411093615197359414`

```
ok=true  217ms  8 档码率
峰值 773765 kbps / 720P / 1280×720
duration 148371ms → 148s
```

**小红书图文** `xhslink.cn/o/A0mSzFJK8FP`

```
ok=true  1 张图
原图 461265 字节 image/jpeg
1080 版 75095 字节 image/jpeg
封面 23092 字节 image/jpeg
```

**小红书图文** `xhslink.cn/o/4OdWYCxfMVz`

```
ok=true  11 张图  972ms
direct.images 11 条  direct.imageOriginals 11 条
```

**小红书视频** `xhslink.cn/o/1EUkPiUo78O`

```
ok=true  type=video
```

**预期失败** `xiaohongshu.com/explore/6ac7701f000000001800508c`

```
ok=false  NOT_FOUND  缺 xsec_token，行为正确
```


---

## 十、前端实现记录（这一轮真正踩到的坑）

记下来，下次别重犯。

### 10.1 小红书视频笔记载体没有封面

视频笔记的 `note.cover` 只有 `{ fileId }`，没有 `url`；`imageList` 里那张是webpic
一次性签名目录的缩略图（`/87adc83e…/1040g…`），把它换域名到 `sns-img-qc` 必 502。
所以封面改走 fileId 专用生成器 `imageFromFileId()`：

| fileId 形态 | 落点 | 实测 |
|---|---|---|
| `notes_pre_post/1040g…` | `sns-img-qc.xhscdn.com/{path}!h5_1080jpg` | 200 / 143559 B |
| 裸 id `1040g2sg…`（视频封面） | `ci.xiaohongshu.com/{id}` | 200 / 302778 B |

裸 id 拼 `ci` 根路径有效，但拼 `ci/notes_pre_post/{id}` 才 200；同一 id 在
`ci.xiaohongshu.com/{裸id}` 下 404。前缀不能丢。

### 10.2 cleanImage 只对稳定路径换域名

`extractImagePath` 认 `notes_pre_post` / `note_pre_post` / `spectrum` / `avatar` 四类，
但只有前两类能安全换到 `sns-img-qc`。其余原样返回、只剥掉 `?imageView2` 参数。
不加这条白名单，视频封面那批会整片 502。

### 10.3 图床镜像链（这是 502 的真正解法）

同一张图在四个域名都有副本，`qc` 最不靠谱（间歇 502 / socket hang up），`bd` 最稳。
`/api/stream` 里按 8 条候选依次试，全部失败才 502：

```
原 url
→ sns-img-bd / sns-img-hw / sns-img-qc  ×  {!h5_1080jpg, 原图}
→ ci.xiaohongshu.com                    ×  {!h5_1080jpg, 原图}
```

代价是失败时多几个请求，收益是 11 张图集从「零星破图」变成 0 失败。
裸 id（视频封面）只有 `ci` 一条路，原地重试一次。

### 10.4 破图不能露 alt 文字

缩略图 `h-14 w-14` 里，一旦图片 502，浏览器会渲染 `alt` 文本；中文 alt 在 56px
的框里竖排换行，把整条缩略带撑变形。所以缩略图和主图一律 `alt=""`，索引和标题
靠 `title` / 角标承担。

### 10.5 右栏参数改竖排

两列网格只占 76px，竖屏 1:2 封面（377px 高）会把卡片撑到 470，右栏中间留 200px
空洞。改成 `divide-y` 竖排（标签左、数值右、每行 26px），高度 ~140px，正好把
空洞填掉，也更像技术参数表。

### 10.6 「全部直链」并入按钮行

原本是按钮下方一个孤立 `<details>`，视觉上悬空。改成按钮行末尾的右对齐文本按钮
（`全部直链 8` ⇄ `收起直链`），展开列表在下一行。顺带删掉按钮行里的
「峰值 xxx kbps」——参数表里已有同一条信息，留着只会把这一行挤到换行。

### 10.7 截图工具：chrome --headless=new 会静默失败

`chrome.exe --headless=new --screenshot=...` 在本机 Chrome 158 上返回码 0 但不产图片，
也不报错。换成 Playwright（`p.chromium.launch(channel="chrome")`）稳定，而且能顺手
拿到 `img.naturalWidth` 判断是不是真的加载成功——排查破图全靠这个。

---

Watermark-Free Studio · 2026-12
