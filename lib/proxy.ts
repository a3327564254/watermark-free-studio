import { signStream } from './sign';
import type { DirectLinks, UnifiedMedia } from './types';

export type { DirectLinks };

function proxy(url: string | null, referer: string): string | null {
  if (!url) return null;
  return `/api/stream?t=${signStream(url, referer)}`;
}

function proxyDownload(url: string | null, referer: string, name: string): string | null {
  if (!url) return null;
  return `/api/stream?t=${signStream(url, referer, { download: name })}`;
}

/** 按上游路径判断扩展名：xhscdn 不带后缀给的是原始 jpg（实测 461KB），带 !h5_1080jpg 的是 75KB 压缩版 */
function guessExt(url: string | null, fallback: string): string {
  if (!url) return fallback;
  const bare = url.split('!')[0].split('?')[0];
  const m = bare.match(/\.(jpe?g|png|webp|heic|avif|gif)$/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : fallback;
}

/**
 * 把上游直链换成经签名的代理地址。
 * 前端永远不直连 CDN —— 否则 Referer 校验会 403。
 */
export function proxify(media: UnifiedMedia, referer: string): UnifiedMedia {
  const safeName = (media.title || `media-${media.id}`)
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 40);

  return {
    ...media,
    cover: proxy(media.cover, referer),
    author: {
      ...media.author,
      avatar: media.author.avatar,
    },
    music: {
      ...media.music,
      url: proxy(media.music.url, referer),
    },
    media: {
      video: {
        ...media.media.video,
        original: proxyDownload(media.media.video.original, referer, `${safeName}.mp4`),
        main: proxyDownload(media.media.video.main, referer, `${safeName}.mp4`),
        backups: media.media.video.backups.map((u) => proxyDownload(u, referer, `${safeName}.mp4`)).filter(Boolean) as string[],
        gears: media.media.video.gears.map((g, i) => ({
          ...g,
          url: proxyDownload(g.url, referer, `${safeName}-${g.label || i}.mp4`) as string,
        })),
      },
      images: media.media.images.map((img, i) => ({
        url: proxyDownload(img.url, referer, `${safeName}-${i + 1}.jpg`),
        original: proxyDownload(
          img.original,
          referer,
          `${safeName}-${i + 1}-原图.${guessExt(img.original, 'jpg')}`
        ),
        live: proxyDownload(img.live, referer, `${safeName}-${i + 1}.mp4`),
      })),
    },
  };
}

/** 保留一份未签名直链，方便用户直接拿 */
export function directLinks(media: UnifiedMedia): DirectLinks {
  return {
    main: media.media.video.main,
    original: media.media.video.original,
    gears: media.media.video.gears.map((g) => ({ label: g.label, url: g.url })),
    images: media.media.images.map((i) => i.url).filter((u): u is string => Boolean(u)),
    imageOriginals: media.media.images
      .map((i) => i.original)
      .filter((u): u is string => Boolean(u)),
    cover: media.cover,
  };
}
