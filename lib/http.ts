import { ParseError } from './errors';

export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

export const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; 2210132C Build/TKQ1.220829.002) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36';

/** 小红书备用 UA：主 UA 拿不到 SSR 数据时换这条重试一次 */
export const XHS_BACKUP_UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';

export interface FetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  method?: string;
  /** 只在 retry 时额外附带的 header，用于换 UA 重试 */
  signal?: AbortSignal;
}

/** 带超时 + 重试的 fetch */
export async function fetchWithRetry(
  url: string,
  options: FetchOptions = {},
  retries = 2
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (options.signal) {
      options.signal.addEventListener('abort', () => controller.abort(), {
        once: true,
      });
    }
    try {
      const res = await fetch(url, {
        method: options.method ?? 'GET',
        headers: options.headers,
        signal: controller.signal,
        redirect: 'follow',
        cache: 'no-store',
      });
      if (res.status >= 500 && attempt < retries) {
        lastError = new Error(`upstream ${res.status}`);
        await sleep(300 * (attempt + 1));
        continue;
      }
      return res;
    } catch (e) {
      lastError = e;
      if (attempt >= retries) break;
      await sleep(300 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }

  throw new ParseError(
    'UPSTREAM_ERROR',
    `上游请求失败: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}

/** 只跟 Location，不下载 body —— 短链解析用 */
export async function followLocation(
  url: string,
  max = 5,
  ua = DESKTOP_UA
): Promise<string> {
  let current = url;
  for (let i = 0; i < max; i += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': ua, Accept: 'text/html,*/*' },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (res.status < 300 || res.status >= 400) return current;
      const loc = res.headers.get('location');
      if (!loc) return current;
      current = loc.startsWith('http')
        ? loc
        : new URL(loc, current).toString();
    } catch {
      return current;
    } finally {
      clearTimeout(timer);
    }
  }
  return current;
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 从任意文本里抠第一个 http(s) 链接，剥掉尾部中英文标点 */
export function extractFirstUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s"'<>]+/i);
  if (!m) return null;
  return m[0].replace(/['"，。；,.;、)）】\]】]+$/u, '');
}

export function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

export function pickString(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export function pickNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** 从 { url_list: [...] } 里安全取第一个 */
export function firstUrl(node: unknown): string | null {
  const rec = asRecord(node);
  if (!rec) return null;
  const list = rec.url_list;
  if (Array.isArray(list)) {
    for (const item of list) {
      const s = pickString(item);
      if (s) return s;
    }
  }
  return pickString(rec.url);
}
