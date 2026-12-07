import { NextRequest } from 'next/server';
import { z } from 'zod';
import { cache } from '@/lib/cache';
import { ParseError, isParseError } from '@/lib/errors';
import { extractFirstUrl } from '@/lib/http';
import { findParser, listPlatforms } from '@/lib/parsers';
import { directLinks, proxify } from '@/lib/proxy';
import type { ParseFailure, ParseResponse } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Body = z.object({
  url: z.string().min(1),
  refresh: z.boolean().optional(),
});

export async function POST(req: NextRequest): Promise<Response> {
  const t0 = Date.now();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail({ ok: false, code: 'BAD_REQUEST', message: '请求体必须是 JSON' });
  }

  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return fail({ ok: false, code: 'BAD_REQUEST', message: '缺少 url 字段' });
  }

  // 用户可能直接贴整段分享文案，先抠链接
  const raw = parsed.data.url.trim();
  const extracted = /^https?:\/\//i.test(raw) ? raw : extractFirstUrl(raw);
  if (!extracted) {
    return fail(
      { ok: false, code: 'BAD_REQUEST', message: '没在输入里找到有效链接' }
    );
  }

  let target: URL;
  try {
    target = new URL(extracted);
  } catch {
    return fail({ ok: false, code: 'BAD_REQUEST', message: '链接格式不正确' });
  }

  let parser;
  try {
    parser = findParser(target);
  } catch (e) {
    const err = e as ParseError;
    return fail(
      {
        ok: false,
        code: err.code,
        message: `${err.message}（当前支持：${listPlatforms()
          .map((p) => p.label)
          .join(' / ')}）`,
      }
    );
  }

  const cacheKey = `parse:${parser.platform}:${extracted}`;
  if (!parsed.data.refresh) {
    const hit = cache.get(cacheKey);
    if (hit) {
      return Response.json({ ...hit, cached: true, elapsedMs: Date.now() - t0 });
    }
  }

  const abort = new AbortController();
  const guard = setTimeout(() => abort.abort(), 25_000);

  try {
    const resolved = await parser.resolve(extracted);
    const detail = await parser.fetchDetail(resolved, abort.signal);
    const media = parser.normalize(detail);

    const result = {
      ok: true as const,
      ...proxify(media, parser.referer),
      direct: directLinks(media),
      referer: parser.referer,
      cached: false,
      elapsedMs: Date.now() - t0,
    };

    cache.set(cacheKey, { ...result }, 600);
    return Response.json(result satisfies ParseResponse);
  } catch (e) {
    if (isParseError(e)) {
      return fail({
        ok: false,
        code: e.code,
        message: e.message,
        ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}),
      });
    }
    const message = e instanceof Error ? e.message : String(e);
    return fail({
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: abort.signal.aborted ? '解析超时（25s）' : `解析失败：${message}`,
    });
  } finally {
    clearTimeout(guard);
  }
}

/** GET 只做探活，把支持的平台吐出来 */
export async function GET() {
  return Response.json({ ok: true, platforms: listPlatforms() });
}

/**
 * 业务失败一律 HTTP 200。解析失败是正常业务结果，不是接口故障；
 * 若跟着抛 4xx/5xx，浏览器 console 会刷一片红色 Failed to load resource，
 * 线上日志也会把「用户贴了过期链接」统计成 5xx 错误率。
 * 前端只认 body 里的 ok / code。
 */
function fail(payload: ParseFailure) {
  return Response.json(payload, { status: 200 });
}
