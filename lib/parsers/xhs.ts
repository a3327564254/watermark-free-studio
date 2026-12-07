import { ParseError } from '../errors';
import {
  DESKTOP_UA,
  XHS_BACKUP_UA,
  asRecord,
  fetchWithRetry,
  firstUrl,
  followLocation,
  pickNumber,
  pickString,
  sleep,
} from '../http';
import type {
  MediaImage,
  PlatformParser,
  ResolveResult,
  UnifiedMedia,
} from '../types';

const INITIAL_STATE_RE =
  /<script>\s*window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})<\/script>/i;

const NOTE_ID_RE =
  /(?:explore|discovery\/item|note)\/([0-9a-f]{24})|(?:noteId|note_id)=([0-9a-f]{24})/i;

/** 裸 undefined 会让 JSON.parse 直接崩，必须先替换 */
function safeParseState(html: string): Record<string, unknown> | null {
  const m = html.match(INITIAL_STATE_RE);
  if (!m) return null;
  const body = m[1].replace(/\bundefined\b/g, 'null');
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    // 兜底：截到最后一个 } 再试一次
    const lastBrace = body.lastIndexOf('}');
    if (lastBrace < 0) return null;
    try {
      return JSON.parse(body.slice(0, lastBrace + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

/** 从 noteDetailMap / noteData 双路径取笔记对象 */
function findNote(
  state: Record<string, unknown>,
  noteId: string
): Record<string, unknown> | null {
  const noteRoot = asRecord(state.note);
  const detailMap = asRecord(noteRoot?.noteDetailMap);
  const entry = asRecord(detailMap?.[noteId]);
  const fromMap = asRecord(entry?.note);
  if (fromMap) return fromMap;

  const noteData = asRecord(state.noteData);
  const data = asRecord(noteData?.data);
  const inner = asRecord(data?.noteData);
  if (inner) return inner;

  // 有些版本 noteDetailMap 的 key 是 "当前笔记"
  if (detailMap) {
    for (const key of Object.keys(detailMap)) {
      const cand = asRecord(asRecord(detailMap[key])?.note);
      if (cand) return cand;
    }
  }
  return null;
}

/**
 * 图集去水印。小红书的 webpic 域名带一次性签名目录，不能简化，
 * 但图片本体在 sns-img-qc 上是按「路径 + !后缀」取的：
 *   /notes_pre_post/{id}!h5_1080jpg  → 1080 宽 jpg（75KB，浏览器能显示）
 *   /notes_pre_post/{id}              → 真原图（HEIC，500KB+）
 * 实测：webpic 域名加 ?imageView2 参数直接 403，所以要换域名而不是改参数。
 */
/**
 * fileId → 两种尺寸。同一个 id 在图集和视频封面里落点不同：
 *   带 notes_pre_post/ 前缀 → sns-img-qc + !h5_1080jpg / 无后缀原图
 *   裸 id（视频封面）        → ci.xiaohongshu.com 直拼，实测 200/302KB
 */
function imageFromFileId(fileId: string): {
  url: string;
  original: string;
} {
  const id = fileId.replace(/^https?:\/\/[^/]+\//, '').replace(/^\//, '');
  if (/^(notes_pre_post|note_pre_post)\//.test(id)) {
    const base = `https://sns-img-qc.xhscdn.com/${id}`;
    return { url: `${base}!h5_1080jpg`, original: base };
  }
  const base = `https://ci.xiaohongshu.com/${id}`;
  return { url: base, original: base };
}

const IMG_STYLE = /^.*\/(notes_pre_post|note_pre_post|spectrum|avatar)\//;

function extractImagePath(url: string): string | null {
  const bare = url.split('!')[0].split('?')[0];
  try {
    const { pathname } = new URL(bare.startsWith('http') ? bare : `https://x${bare}`);
    const m = pathname.match(/(notes_pre_post|note_pre_post|spectrum|avatar)\/.+$/);
    if (m) return m[0];
    const parts = pathname.split('/').filter(Boolean);
    return parts.length ? parts.slice(-2).join('/') : null;
  } catch {
    void IMG_STYLE;
    return null;
  }
}

function cleanImage(url: string | null): {
  url: string | null;
  original: string | null;
} {
  if (!url) return { url: null, original: null };
  const path = extractImagePath(url);
  if (!path) {
    // 认不出结构就原样给（去掉缩放参数），至少不会更差
    const bare = url.split('?')[0].replace(/^http:/, 'https:');
    return { url: bare || null, original: bare || null };
  }
  // 只有 notes_pre_post / note_pre_post 这类稳定路径能换到 sns-img-qc。
  // 视频封面走的是 webpic 的一次性签名目录（/87adc83e…/1040g…），换域名必 502，
  // 这种原样返回，只去掉 imageView2 缩放参数。
  if (!/^notes_pre_post\/|^note_pre_post\//.test(path)) {
    const bare = url.split('!')[0].split('?')[0].replace(/^http:/, 'https:');
    return { url: bare || null, original: bare || null };
  }
  const base = `https://sns-img-qc.xhscdn.com/${path}`;
  return { url: `${base}!h5_1080jpg`, original: base };
}

function pickStream(note: Record<string, unknown>): {
  url: string | null;
  codec: string;
  width: number | null;
  height: number | null;
  /** 毫秒，小红书下发的是 ms */
  durationMs: number | null;
  /** 平均码率 bps，档位条目上的 avgBitrate */
  bitrate: number;
} {
  const video = asRecord(note.video);
  const media = asRecord(video?.media);
  const stream = asRecord(media?.stream);

  for (const codec of ['h265', 'h264', 'av1']) {
    const list = stream?.[codec];
    if (!Array.isArray(list) || list.length === 0) continue;

    const parsed = list
      .map((item) => {
        const rec = asRecord(item);
        if (!rec) return null;
        const url =
          pickString(rec.masterUrl) ??
          (Array.isArray(rec.backupUrls)
            ? rec.backupUrls.map((u) => pickString(u)).find(Boolean) ?? null
            : null);
        if (!url) return null;
        return {
          url: url as string,
          codec,
          width: pickNumber(rec.width),
          height: pickNumber(rec.height),
        };
      })
      .filter(
        (
          x
        ): x is {
          url: string;
          codec: string;
          width: number | null;
          height: number | null;
        } => x !== null
      )
      .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));

    if (parsed[0]) {
      // 时长和码率都在档位条目上：h264[0].duration（毫秒）/ avgBitrate
      const first = (stream?.[codec] as Record<string, unknown>[])[0];
      const firstRec = asRecord(first) ?? {};
      return {
        url: parsed[0].url,
        codec,
        width: parsed[0].width,
        height: parsed[0].height,
        durationMs:
          pickNumber(firstRec.duration) ??
          pickNumber(video?.duration) ??
          pickNumber(media?.duration) ??
          null,
        bitrate: pickNumber(firstRec.avgBitrate) ?? 0,
      };
    }
  }
  return {
    url: null,
    codec: '',
    width: null,
    height: null,
    durationMs: null,
    bitrate: 0,
  };
}

/**
 * 实况图的视频地址。
 * 小红书的实况（Live Photo）在不同版本里落在三种地方：
 *   1. imageList[].livePhoto.masterUrl / livePhoto.play_addr
 *   2. imageList[].video.masterUrl / video.play_addr
 *   3. imageList[].stream.h264[].masterUrl（多数新版是这条）
 * 任何一条拿到就走，别只看一种结构，否则实况会静默变成静态图。
 */
function extractLiveUrl(rec: Record<string, unknown>): string | null {
  const holders = ['livePhoto', 'video'].map((k) => asRecord(rec[k]));

  for (const holder of holders) {
    if (!holder) continue;
    const direct =
      pickString(holder.masterUrl) ??
      pickString(holder.url) ??
      pickString(holder.backupUrl);
    if (direct) return direct;
    const addr = asRecord(holder.play_addr);
    const fromAddr = addr ? firstUrl(addr) : null;
    if (fromAddr) return fromAddr;
    const stream = asRecord(holder.stream);
    const hit = stream ? pickStreamUrl(stream) : null;
    if (hit) return hit;
  }

  // stream 直接挂在 image 上
  const stream = asRecord(rec.stream);
  if (stream) {
    const hit = pickStreamUrl(stream);
    if (hit) return hit;
  }

  return null;
}

function pickStreamUrl(stream: Record<string, unknown>): string | null {
  for (const codec of ['h264', 'h265', 'av1', 'h266']) {
    const arr = Array.isArray(stream[codec]) ? (stream[codec] as unknown[]) : [];
    for (const item of arr) {
      const rec = asRecord(item);
      const url =
        pickString(rec?.masterUrl) ??
        pickString(rec?.backupUrl) ??
        (rec ? firstUrl(rec) : null);
      if (url) return url;
    }
  }
  return null;
}

/**
 * 图片真实地址。新版笔记把地址挪进了 infoList[].url（每条带 imageScene），
 * 只认 urlDefault/urlPre 会拿到 null —— 实况笔记尤其容易空。
 */
function pickImageUrl(rec: Record<string, unknown>): string | null {
  const direct =
    pickString(rec.urlDefault) ?? pickString(rec.urlPre) ?? pickString(rec.url);
  if (direct) return direct;

  const infoList = Array.isArray(rec.infoList) ? (rec.infoList as unknown[]) : [];
  for (const item of infoList) {
    const info = asRecord(item);
    const url = pickString(info?.url) ?? pickString(info?.urlDefault);
    if (url) return url;
  }

  return null;
}

function collectImages(note: Record<string, unknown>): MediaImage[] {
  const list = Array.isArray(note.imageList) ? note.imageList : [];
  return list.map((item) => {
    const rec = asRecord(item) ?? {};
    const rawUrl = pickImageUrl(rec);
    const cleaned = cleanImage(rawUrl);

    // 地址全空但有 fileId：直接按 id 拼图床，总比空着强
    const fileId = pickString(rec.fileId);
    const fromId = fileId ? imageFromFileId(fileId) : null;

    // webpic / spectrum 目录换域名会 403/502，这种时候 fileId 拼的图床更稳，优先它
    const unstable = !cleaned.url || /webpic|spectrum/.test(cleaned.url);
    const finalUrl = (unstable ? fromId?.url : null) ?? cleaned.url ?? fromId?.url ?? null;
    if (!finalUrl) {
      console.warn(
        '[xhs] 图片没有地址 | keys=' +
          Object.keys(rec).join(',') +
          ' | fileId=' +
          String(fileId ?? 'none') +
          ' | infoList=' +
          JSON.stringify(rec.infoList ?? null)?.slice(0, 400)
      );
    }

    return {
      url: finalUrl,
      original:
        (unstable ? fromId?.original : null) ??
        cleaned.original ??
        fromId?.original ??
        null,
      live: extractLiveUrl(rec),
    };
  });
}

export const xhsParser: PlatformParser = {
  platform: 'xiaohongshu',
  label: '小红书',
  hosts: [
    'xhslink.com',
    'xhslink.cn',
    'xhs.cn',
    'www.xiaohongshu.com',
    'xiaohongshu.com',
  ],
  referer: 'https://www.xiaohongshu.com/',

  detect(url: URL): boolean {
    // iOS 分享出来的是 xhslink.cn，漏了它会静默走到「不支持」
    return /(^|\.)xiaohongshu\.com$/.test(url.hostname) ||
      /(^|\.)xhslink\.(com|cn)$/.test(url.hostname) ||
      /(^|\.)xhs\.cn$/.test(url.hostname);
  },

  async resolve(url: string): Promise<ResolveResult> {
    // 分享链接里的 xhs.com 先换回 xhslink.com，重定向更稳
    let target = url.replace(/xhs\.com/g, 'xhslink.com');

    let noteId = target.match(NOTE_ID_RE);
    let id = noteId ? (noteId[1] ?? noteId[2]) : null;

    if (!id) {
      target = await followLocation(target, 5, XHS_BACKUP_UA);
      noteId = target.match(NOTE_ID_RE);
      id = noteId ? (noteId[1] ?? noteId[2]) : null;
    }

    if (!id) {
      throw new ParseError('NOT_FOUND', '无法从该链接提取笔记 ID');
    }

    const token = new URL(target).searchParams.get('xsec_token') ?? '';

    return {
      id,
      canonicalUrl: target,
      extra: token ? { xsec_token: token } : {},
    };
  },

  async fetchDetail(ctx, signal): Promise<Record<string, unknown>> {
    const cookie = process.env.XHS_COOKIE ?? '';

    const request = async (ua: string) => {
      const headers: Record<string, string> = {
        'User-Agent': ua,
        Referer: 'https://www.xiaohongshu.com/',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      };
      if (cookie) headers.Cookie = cookie;

      const res = await fetchWithRetry(ctx.canonicalUrl, {
        headers,
        timeoutMs: 15_000,
        signal,
      });
      if (!res.ok) {
        throw new ParseError('UPSTREAM_ERROR', `笔记页 HTTP ${res.status}`);
      }
      return { finalUrl: res.url, html: await res.text() };
    };

    // 顺序很关键：手机 UA 走的是 noteData 分支，桌面 UA 无 Cookie 会直接 302 到 /login
    let state: Record<string, unknown> | null = null;
    let landed = '';
    let sawLogin = false;
    let saw404 = false;

    for (const ua of [XHS_BACKUP_UA, DESKTOP_UA]) {
      const r = await request(ua);
      landed = r.finalUrl;

      if (/\/login/i.test(r.finalUrl)) {
        sawLogin = true;
        continue;
      }
      if (/\/404/i.test(r.finalUrl)) {
        saw404 = true;
        continue;
      }

      state = safeParseState(r.html);
      if (state) break;

      const captcha = /验证码|verify|captcha/i.test(r.html);
      if (captcha) {
        throw new ParseError(
          'RISK_CONTROL',
          '触发小红书风控（需验证码），配置 XHS_COOKIE 或稍后重试',
          { retryAfter: 120 }
        );
      }
      await sleep(300);
    }

    if (!state) {
      if (sawLogin) {
        throw new ParseError(
          'PRIVATE',
          '小红书要求登录才能看这条笔记。在服务端配 XHS_COOKIE 后即可解析'
        );
      }
      if (saw404) {
        throw new ParseError(
          'NOT_FOUND',
          '笔记打不开：链接里的 xsec_token 失效或已过期，重新在 App 里复制一次分享链接'
        );
      }
      throw new ParseError(
        'NOT_FOUND',
        '未拿到笔记数据（页面结构可能已变，或链接里的 xsec_token 过期）'
      );
    }

    const note = findNote(state, ctx.id);
    if (!note) {
      const errNote = asRecord(asRecord(state.errorNoteData)?.noteData);
      if (errNote) {
        throw new ParseError('PRIVATE', '笔记不可见（作者设了权限或已删除）');
      }
      throw new ParseError('NOT_FOUND', '笔记不存在、已删除或仅自己可见');
    }

    return note;
  },

  detectRisk(raw: Record<string, unknown>): string | null {
    if (!raw || Object.keys(raw).length === 0) return 'empty_body';
    return null;
  },

  normalize(raw: Record<string, unknown>): UnifiedMedia {
    const note = raw;
    const user = asRecord(note.user) ?? {};
    const interact = asRecord(note.interactInfo) ?? {};
    const stream = pickStream(note);
    const images = collectImages(note);

    const type =
      pickString(note.type) === 'video' || stream.url ? 'video' : 'image';

    // 封面：视频笔记的 imageList 只有一张「封面缩略图」，走的是 webpic 一次性签名目录，
    // 换域名到 sns-img-qc 会 502。所以优先用 note.cover.fileId 直拼 ci 域名（实测 200/302KB）。
    const coverFileId = pickString(asRecord(note.cover)?.fileId);
    const cover =
      (coverFileId ? imageFromFileId(coverFileId).url : null) ??
      images[0]?.url ??
      cleanImage(pickString(asRecord(note.cover)?.url)).url ??
      null;

    const title = pickString(note.title) ?? '';
    const desc = pickString(note.desc) ?? '';

    return {
      platform: 'xiaohongshu',
      type,
      id: pickString(note.noteId) ?? '',
      title: (title || desc.split('\n')[0]).slice(0, 80),
      desc,
      author: {
        nickname: pickString(user.nickname) ?? pickString(user.nickName) ?? '',
        avatar: pickString(user.avatar) ?? '',
        secUid: '',
        uid: pickString(user.userId) ?? '',
      },
      cover,
      // 小红书 video.duration 是毫秒；没下发就留空，前端不显示时长
      duration: stream.durationMs
        ? stream.durationMs > 1000
          ? Math.round(stream.durationMs / 1000)
          : Math.round(stream.durationMs)
        : null,
      music: { title: '', url: null },
      media: {
        video: {
          vid: null,
          original: stream.url,
          main: stream.url,
          backups: [],
          gears: stream.url
            ? [
                {
                  label: stream.codec === 'h265' ? 'H.265 原画' : '原画',
                  bitrate: stream.bitrate,
                  width: stream.width,
                  height: stream.height,
                  url: stream.url,
                },
              ]
            : [],
        },
        images,
      },
      stats: {
        digg: pickNumber(interact.likedCount) ?? 0,
        comment: pickNumber(interact.commentCount) ?? 0,
        share: pickNumber(interact.shareCount) ?? 0,
        collect: pickNumber(interact.collectedCount) ?? 0,
      },
    };
  },
};
