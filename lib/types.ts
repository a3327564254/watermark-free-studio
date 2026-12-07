export type Platform = 'douyin' | 'xiaohongshu' | 'kuaishou' | 'bilibili';

export type MediaKind = 'video' | 'image';

export interface MediaImage {
  /** 预览/下载用的 1080 jpg（浏览器能直接显示） */
  url: string | null;
  /** 真原图（小红书去掉 !h5_1080jpg 后缀，取到 461KB 原始 jpg） */
  original: string | null;
  /** 实况（Live Photo）那一小段 720p MP4 */
  live: string | null;
}

export interface MediaGear {
  label: string;
  bitrate: number;
  width?: number | null;
  height?: number | null;
  url: string;
}

export interface UnifiedVideo {
  /** 平台内部 vid，用于再拼原画接口 */
  vid: string | null;
  /** 原画直链（需走 /api/stream 播放） */
  original: string | null;
  /** 主无水印流 */
  main: string | null;
  /** 备用 CDN */
  backups: string[];
  gears: MediaGear[];
}

export interface UnifiedMedia {
  platform: Platform;
  type: MediaKind;
  id: string;
  title: string;
  desc: string;
  author: {
    nickname: string;
    avatar: string;
    secUid: string;
    uid: string;
  };
  cover: string | null;
  /** 时长，秒。抖音下发毫秒，解析器里已 /1000 */
  duration: number | null;
  music: { title: string; url: string | null };
  media: {
    video: UnifiedVideo;
    images: MediaImage[];
  };
  stats: {
    digg: number;
    comment: number;
    share: number;
    collect: number;
  };
}

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNSUPPORTED'
  | 'NOT_FOUND'
  | 'PRIVATE'
  | 'RISK_CONTROL'
  | 'UPSTREAM_ERROR';

/** 未签名的原始直链，给用户复制用 */
export interface DirectLinks {
  main: string | null;
  original: string | null;
  gears: { label: string; url: string }[];
  /** 每张图的 1080 jpg（浏览器能显示） */
  images: string[];
  /** 每张图的真原图；小红书这条是原始 jpg（实测 461KB，比 1080 版大 6 倍） */
  imageOriginals: string[];
  cover: string | null;
}

export interface ParseSuccess extends UnifiedMedia {
  ok: true;
  cached: boolean;
  elapsedMs: number;
  /** 该平台的 Referer，前端拿去做提示 */
  referer: string;
  /** 未签名直链（媒体 url 字段里是签名代理地址） */
  direct?: DirectLinks;
}

export interface ParseFailure {
  ok: false;
  code: ErrorCode;
  message: string;
  retryAfter?: number;
}

export type ParseResponse = ParseSuccess | ParseFailure;

export interface ResolveResult {
  id: string;
  canonicalUrl: string;
  extra?: Record<string, string>;
}

export interface PlatformParser {
  readonly platform: Platform;
  readonly label: string;
  readonly hosts: string[];
  readonly referer: string;

  detect(url: URL): boolean;
  resolve(url: string): Promise<ResolveResult>;
  fetchDetail(
    ctx: ResolveResult,
    signal?: AbortSignal
  ): Promise<Record<string, unknown>>;
  normalize(raw: Record<string, unknown>): UnifiedMedia;
  detectRisk(raw: Record<string, unknown>): string | null;
}
