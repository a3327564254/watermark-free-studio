import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET =
  process.env.STREAM_SIGN_SECRET ?? 'change-me-in-production-please';

const TTL_MS = 10 * 60 * 1000;

interface StreamPayload {
  url: string;
  referer: string;
  exp: number;
  /** 下载模式：强制 Content-Disposition */
  dl?: string;
}

function hmac(input: string): string {
  return createHmac('sha256', SECRET).update(input).digest('base64url');
}

/** 签一个媒体代理令牌，返回 base64url，前端直接拼在 ?t= 上 */
export function signStream(
  url: string,
  referer: string,
  options: { download?: string; ttlMs?: number } = {}
): string {
  const payload: StreamPayload = {
    url,
    referer,
    exp: Date.now() + (options.ttlMs ?? TTL_MS),
    ...(options.download ? { dl: options.download } : {}),
  };
  const body = JSON.stringify(payload);
  const b64 = Buffer.from(body).toString('base64url');
  // 签名对象必须是 b64 本身，验签端才拿得到同样的字符串
  const raw = `${b64}|${hmac(b64)}`;
  return Buffer.from(raw).toString('base64url');
}

/** 验签，返回 payload 或 null */
export function verifyStream(token: string): StreamPayload | null {
  try {
    const raw = Buffer.from(token, 'base64url').toString();
    const sep = raw.lastIndexOf('|');
    if (sep < 0) return null;
    const body = raw.slice(0, sep);
    const sig = raw.slice(sep + 1);

    const expected = hmac(body);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(
      Buffer.from(body, 'base64url').toString()
    ) as StreamPayload;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return null;
    if (typeof payload.url !== 'string' || typeof payload.referer !== 'string')
      return null;
    return payload;
  } catch {
    return null;
  }
}

export type { StreamPayload };
