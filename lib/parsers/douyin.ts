import { ParseError } from '../errors';
import {
  MOBILE_UA,
  asRecord,
  fetchWithRetry,
  firstUrl,
  followLocation,
  pickNumber,
  pickString,
} from '../http';
import type {
  MediaGear,
  MediaImage,
  PlatformParser,
  ResolveResult,
  UnifiedMedia,
} from '../types';

/** 免 Cookie、免签名的移动端详情接口（2026-12 实测可用） */
const DETAIL_ENDPOINT = 'https://api.amemv.com/aweme/v1/aweme/detail/';

/** 原画播放接口，302 后即真实 mp4 */
const ORIGINAL_PLAY = 'https://aweme.snssdk.com/aweme/v1/play/';

/** 命中即代表风控，不是业务错误 */
const RISK_CODES = new Set([8, 2154, 2156, 10000, 10001]);

const ID_RE = /(?:video|note)\/(\d{15,20})|(?:modal_id|aweme_id)=(\d{15,20})|\/(\d{15,20})(?:[?#/]|$)/;

function extractId(text: string): string | null {
  const m = text.match(ID_RE);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? null;
}

/** 老接口的 playwm → play，新接口本身干净，但保留兜底 */
function unwatermark(url: string): string {
  return url.replace('/playwm/', '/play/');
}

function cleanUrls(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((u) => pickString(u))
    .filter((u): u is string => Boolean(u))
    .map(unwatermark);
}

/** 抖音 duration 下发毫秒（148371），本地统一成秒（148.371 → 148） */
function toSeconds(ms: number | null): number | null {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  return ms > 1000 ? Math.round(ms / 1000) : Math.round(ms);
}

/**
 * 按"短边"判断清晰度档。
 * 竖屏视频是 720×1278 这种，若用长边会被误判成 1080P，
 * 结果同一条视频出现两个「1080P」，用户根本分不出区别。
 */
function gearLabel(
  width: number | null,
  height: number | null,
  bitrate: number
): string {
  const short = Math.min(width ?? 0, height ?? 0) || Math.max(width ?? 0, height ?? 0);
  if (short >= 2160) return '4K';
  if (short >= 1440) return '2K';
  if (short >= 1080) return '1080P';
  if (short >= 720) return '720P';
  if (short >= 540) return '540P';
  if (short >= 480) return '480P';
  if (bitrate >= 3_000_000) return '高码率';
  if (bitrate >= 1_000_000) return '标准';
  return '流畅';
}

export const douyinParser: PlatformParser = {
  platform: 'douyin',
  label: '抖音',
  hosts: ['v.douyin.com', 'www.douyin.com', 'www.iesdouyin.com', 'douyin.com'],
  referer: 'https://www.douyin.com/',

  detect(url: URL): boolean {
    return /(^|\.)douyin\.com$/.test(url.hostname) ||
      /(^|\.)iesdouyin\.com$/.test(url.hostname);
  },

  async resolve(url: string): Promise<ResolveResult> {
    const direct = extractId(url);
    if (direct) {
      return { id: direct, canonicalUrl: `https://www.douyin.com/video/${direct}` };
    }

    // 短链：只读 Location，不下载 body
    const real = await followLocation(url, 5);
    const id = extractId(real);
    if (!id) {
      throw new ParseError('NOT_FOUND', '无法从该链接提取作品 ID，请确认是作品分享链接');
    }
    return { id, canonicalUrl: real };
  },

  async fetchDetail(ctx, signal) {
    const qs = new URLSearchParams({
      aweme_id: ctx.id,
      aid: '6383',
      device_platform: 'web',
      version_code: '190500',
      version_name: '19.5.0',
    });

    const res = await fetchWithRetry(
      `${DETAIL_ENDPOINT}?${qs.toString()}`,
      {
        headers: {
          'User-Agent': MOBILE_UA,
          Accept: 'application/json, text/plain, */*',
          Referer: 'https://www.douyin.com/',
        },
        timeoutMs: 15_000,
        signal,
      },
      2
    );

    if (!res.ok) {
      throw new ParseError('UPSTREAM_ERROR', `详情接口 HTTP ${res.status}`);
    }

    let json: Record<string, unknown>;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      throw new ParseError('UPSTREAM_ERROR', '详情接口返回非 JSON');
    }

    const risk = this.detectRisk(json);
    if (risk) {
      throw new ParseError('RISK_CONTROL', `触发平台风控（${risk}），稍后重试`, {
        retryAfter: 60,
      });
    }

    const detail = asRecord(json.aweme_detail);
    if (!detail) {
      const filter = asRecord(json.filter_detail);
      const reason = pickString(filter?.filter_reason);
      const msg =
        reason === 'core_dep' || reason === 'delete'
          ? '作品已删除或不存在'
          : reason === 'private'
            ? '作品已设为私密'
            : `详情为空（${reason ?? '未知原因'}）`;
      throw new ParseError(reason === 'private' ? 'PRIVATE' : 'NOT_FOUND', msg, {
        details: json,
      });
    }

    if (pickString(detail.aweme_id) !== ctx.id) {
      throw new ParseError('UPSTREAM_ERROR', '详情接口返回的作品 ID 不匹配');
    }

    return detail;
  },

  detectRisk(raw: Record<string, unknown>): string | null {
    if (!raw || Object.keys(raw).length === 0) return 'empty_body';
    const code = pickNumber(raw.status_code);
    if (code !== null && RISK_CODES.has(code)) return `status_code:${code}`;
    if (raw.verify_center_decision_conf) return 'verify_center';
    if (raw.captcha || raw.verify_page) return 'captcha_page';
    return null;
  },

  normalize(raw: Record<string, unknown>): UnifiedMedia {
    const video = asRecord(raw.video) ?? {};
    const author = asRecord(raw.author) ?? {};
    const music = asRecord(raw.music) ?? {};
    const stats = asRecord(raw.statistics) ?? {};

    const playAddr = asRecord(video.play_addr) ?? {};
    const vid =
      pickString(playAddr.uri) ?? pickString(video.uri) ?? null;

    const mainUrls = cleanUrls(playAddr.url_list);

    const gears: MediaGear[] = (Array.isArray(video.bit_rate) ? video.bit_rate : [])
      .map((g) => {
        const gear = asRecord(g);
        if (!gear) return null;
        const addr = asRecord(gear.play_addr);
        const url = cleanUrls(addr?.url_list)[0];
        if (!url) return null;
        const bitrate = pickNumber(gear.bit_rate) ?? 0;
        const height = pickNumber(addr?.height) ?? null;
        const width = pickNumber(addr?.width) ?? null;
        const item: MediaGear = {
          label: gearLabel(width, height, bitrate),
          bitrate,
          width,
          height,
          url,
        };
        return item;
      })
      .filter((g): g is MediaGear => g !== null)
      .sort((a, b) => b.bitrate - a.bitrate);

    const images: MediaImage[] = (Array.isArray(raw.images) ? raw.images : []).map(
      (img) => {
        const rec = asRecord(img) ?? {};
        const liveVideo = asRecord(rec.video);
        const liveAddr = asRecord(liveVideo?.play_addr);
        return {
          url: firstUrl(rec) ?? cleanUrls(rec.url_list)[0] ?? null,
          original: null,
          live: cleanUrls(liveAddr?.url_list)[0] ?? null,
        };
      }
    );

    const cover =
      firstUrl(asRecord(video.origin_cover)) ??
      firstUrl(asRecord(video.cover)) ??
      null;

    const desc = pickString(raw.desc) ?? '';

    return {
      platform: 'douyin',
      type: images.length > 0 ? 'image' : 'video',
      id: String(raw.aweme_id ?? ''),
      title: desc.split('\n')[0].trim().slice(0, 80),
      desc,
      author: {
        nickname: pickString(author.nickname) ?? '',
        avatar: firstUrl(author.avatar_thumb) ?? firstUrl(author.avatar_medium) ?? '',
        secUid: pickString(author.sec_uid) ?? '',
        uid: String(author.uid ?? ''),
      },
      cover,
      // 抖音 duration 是毫秒，统一成秒（前端 fmtDuration 直接按秒处理）
      duration: toSeconds(pickNumber(video.duration)),
      music: {
        title: pickString(music.title) ?? '',
        url: firstUrl(music.play_url),
      },
      media: {
        video: {
          vid,
          original: vid
            ? `${ORIGINAL_PLAY}?video_id=${encodeURIComponent(vid)}&ratio=1080p&line=0`
            : null,
          main: mainUrls[0] ?? gears[0]?.url ?? null,
          backups: mainUrls.slice(1),
          gears,
        },
        images,
      },
      stats: {
        digg: pickNumber(stats.digg_count) ?? 0,
        comment: pickNumber(stats.comment_count) ?? 0,
        share: pickNumber(stats.share_count) ?? 0,
        collect: pickNumber(stats.collect_count) ?? 0,
      },
    };
  },
};
