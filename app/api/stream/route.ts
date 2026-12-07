import { NextRequest } from 'next/server';
import { verifyStream } from '@/lib/sign';
import { DESKTOP_UA } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 小红书图床镜像链。
 * 同一张图在四个域名下都有副本：sns-img-qc / bd / hw / ci.xiaohongshu.com。
 * qc 最常抽搐（502、socket hang up），bd 最稳，所以按 bd → hw → qc → ci 的顺序兜底，
 * 每个域名先试压缩版（!h5_1080jpg）再试原图。
 */
function buildMirrors(url: string): string[] {
  const out: string[] = [url];
  const bare = url.split('!')[0];
  const m = bare.match(
    /^https:\/\/(?:sns-img-(?:qc|bd|hw)|ci)\.xhscdn\.com\/(notes_pre_post\/.+)$/
  );

  if (m) {
    const path = m[1];
    for (const host of ['sns-img-bd', 'sns-img-hw', 'sns-img-qc']) {
      out.push(`https://${host}.xhscdn.com/${path}!h5_1080jpg`);
      out.push(`https://${host}.xhscdn.com/${path}`);
    }
    out.push(`https://ci.xiaohongshu.com/${path}!h5_1080jpg`);
    out.push(`https://ci.xiaohongshu.com/${path}`);
  } else if (/!h5_1080jpg$/.test(url)) {
    out.push(bare);
  }
  // 裸 fileId（视频封面）只有 ci 一条路，只能原地重试一次
  if (/^https:\/\/ci\.xiaohongshu\.com\/[^/]+$/.test(url)) out.push(url);

  return [...new Set(out.filter(Boolean))];
}

/**
 * 媒体流代理：注入上游要求的 Referer / UA，透传 Range 让浏览器能拖进度条。
 * 令牌必须签名且 10 分钟内有效，否则就是个开放代理。
 */
export async function GET(req: NextRequest): Promise<Response> {
  const token = req.nextUrl.searchParams.get('t');
  if (!token) {
    return new Response('missing token', { status: 400 });
  }

  const payload = verifyStream(token);
  if (!payload) {
    return new Response('invalid or expired token', { status: 403 });
  }

  const headers: Record<string, string> = {
    'User-Agent': DESKTOP_UA,
    Referer: payload.referer,
    Accept: '*/*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
  };

  const range = req.headers.get('range');
  if (range) headers.Range = range;

  // 小红书把同一张图摆在四个图床域名后面（qc / bd / hw / ci），
  // 单域名会零星返回 502 / socket hang up（qc 尤其差），换域名就拿到。
  // 所以失败时按「换域名 → 降后缀」排出一条降级链，逐个试。
  const attempts = buildMirrors(payload.url);

  let upstream: Response | null = null;
  let lastError = '';
  for (let i = 0; i < attempts.length; i += 1) {
    try {
      upstream = await fetch(attempts[i]!, {
        headers,
        redirect: 'follow',
        cache: 'no-store',
      });
      // 5xx 也当作上游抖动，继续走下一档
      if (upstream.ok || upstream.status === 206) break;
      lastError = `upstream ${upstream.status}`;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      upstream = null;
    }
    if (i < attempts.length - 1) await new Promise((r) => setTimeout(r, 80));
  }

  if (!upstream) {
    return new Response(`upstream fetch failed: ${lastError}`, { status: 502 });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`upstream ${upstream.status}`, {
      status: upstream.status === 403 ? 403 : 502,
    });
  }

  const out = new Headers();
  const passthrough = [
    'content-type',
    'content-length',
    'accept-ranges',
    'content-range',
    'last-modified',
    'etag',
  ];
  for (const key of passthrough) {
    const v = upstream.headers.get(key);
    if (v) out.set(key, v);
  }

  if (!out.has('content-type')) {
    const guess = payload.url.match(/\.(mp4|m4a|jpg|jpeg|png|webp|heic)(\?|$)/i);
    out.set(
      'content-type',
      guess
        ? {
            mp4: 'video/mp4',
            m4a: 'audio/mp4',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            png: 'image/png',
            webp: 'image/webp',
            heic: 'image/heic',
          }[guess[1].toLowerCase()] ?? 'application/octet-stream'
        : 'application/octet-stream'
    );
  }

  if (payload.dl) {
    const ascii = payload.dl.replace(/[^\x20-\x7e]/g, '_');
    out.set(
      'content-disposition',
      `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(payload.dl)}`
    );
  } else {
    out.set('content-disposition', 'inline');
  }

  out.set('cache-control', 'private, max-age=3600');
  out.set('access-control-allow-origin', '*');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: out,
  });
}

export async function HEAD(req: NextRequest): Promise<Response> {
  const res = await GET(req);
  return new Response(null, { status: res.status, headers: res.headers });
}
