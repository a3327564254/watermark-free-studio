'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { GlassPanel } from '@/components/glass/GlassPanel';
import { CaptionBlock } from '@/components/parse/CaptionBlock';
import { DownloadBar } from '@/components/parse/DownloadBar';
import { MediaGrid } from '@/components/parse/MediaGrid';
import { SafeImage } from '@/components/parse/SafeImage';
import { useToast } from '@/components/ui/Toast';
import { PlatformChip, StatPill } from '@/components/parse/ResultBits';
import { VideoPreview } from '@/components/parse/VideoPreview';
import { cn } from '@/lib/cn';
import type { ParseSuccess } from '@/lib/types';

/**
 * 结果卡：只讲用户关心的四件事——能看、能存、能复制、能读文案。
 * 苹果 Pro 式布局：顶条元信息 + 左预览右内容，手机单列。
 */
export function ResultCard({
  data,
  onRefresh,
  sourceUrl,
}: {
  data: ParseSuccess;
  onRefresh?: () => void;
  /** 原始输入链接，仅用于诊断入口 */
  sourceUrl?: string | null;
}) {
  const [activeImage, setActiveImage] = useState(0);
  const toast = useToast();

  const video = data.media.video;
  const images = data.media.images ?? [];
  const isVideo = data.type === 'video' && Boolean(video.main);

  const idx = Math.min(activeImage, Math.max(images.length - 1, 0));
  const current = images[idx];

  const topGear = useMemo(() => {
    const withSize = video.gears.filter((g) => g.width && g.height);
    if (withSize.length === 0) return null;
    return withSize.sort(
      (a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0)
    )[0];
  }, [video.gears]);

  const ratio =
    topGear?.width && topGear?.height ? topGear.width / topGear.height : 9 / 16;
  const wide = isVideo && ratio > 1.15;
  const leftWidth = wide ? 'md:w-[400px]' : isVideo ? 'md:w-[252px]' : 'md:w-[272px]';

  const quality = topGear?.height ? `${topGear.height}P` : null;

  // 有图没拿到地址时直接说出来，别让用户对着灰块猜
  const missingAddr = images.filter((i) => !i.url).length;

  /** 实况 = 一张静态图 + 一段几秒的 mp4，两个都发给浏览器，用户自己合成或当短视频用 */
  const saveLive = (img: (typeof images)[number] | undefined, i: number) => {
    if (!img?.live) return;
    const base = `live-${data.id}-${i + 1}`;
    const fire = (href: string, name: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    fire(img.original ?? img.url ?? '', `${base}.jpg`);
    setTimeout(() => fire(img.live!, `${base}.mp4`), 500);
    toast('实况开始下载', { desc: '一张 jpg + 一段 mp4，允许浏览器多文件下载' });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
    >
    <GlassPanel className="p-0 shadow-[0_2px_14px_rgba(0,0,0,0.05)]" intensity="lg">
      {/* 顶条 */}
      <div className="flex items-center gap-2.5 border-b border-hair px-4 py-3">
        <PlatformChip platform={data.platform} />

        <span className="rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-medium text-muted">
          {isVideo
            ? quality
              ? `无水印 · ${quality}`
              : '无水印视频'
            : `图集 ${images.length} 张`}
        </span>

        {missingAddr > 0 && (
          <button
            type="button"
            onClick={() =>
              sourceUrl &&
              window.open(
                `/api/diag?url=${encodeURIComponent(sourceUrl)}`,
                '_blank'
              )
            }
            title="看这条笔记的原始字段结构"
            className="rounded-full bg-[#ff9f0a]/15 px-2 py-0.5 text-[11px] font-medium text-[#b25000] transition hover:bg-[#ff9f0a]/25 dark:text-[#ffb340]"
          >
            {missingAddr} 张缺地址 · 诊断
          </button>
        )}

        <div className="ml-auto flex min-w-0 items-center gap-2">
          {data.author.avatar && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.author.avatar}
              alt=""
              className="h-5 w-5 shrink-0 rounded-full object-cover"
            />
          )}
          <span className="max-w-[8.5em] truncate text-[12px] text-muted">
            {data.author.nickname || '未知作者'}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-3.5 sm:p-4 md:flex-row md:gap-5 md:p-5">
        {/* 预览 */}
        <div className={cn('w-full shrink-0 self-start', leftWidth)}>
          {isVideo ? (
            <VideoPreview
              src={video.main}
              poster={data.cover}
              aspect={ratio > 0.4 && ratio < 2.4 ? ratio : undefined}
            />
          ) : (
            <div className="relative overflow-hidden rounded-[14px] bg-canvas">
              <SafeImage
                sources={[current?.url, current?.original, data.cover]}
                index={idx + 1}
                eager
                wrapperClassName="mx-auto max-h-[62svh] w-full object-contain md:max-h-[420px]"
              />
              <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
                {idx + 1} / {images.length}
              </span>
              {current?.live && (
                <span className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10.5px] font-medium text-white backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
                  实况
                </span>
              )}
            </div>
          )}
        </div>

        {/* 内容 */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
          <div className="space-y-3.5">
          <CaptionBlock title={data.title} desc={data.desc} />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-0.5">
            <StatPill label="赞" value={data.stats.digg} />
            <StatPill label="评" value={data.stats.comment} />
            {data.stats.collect > 0 ? (
              <StatPill label="藏" value={data.stats.collect} />
            ) : (
              <StatPill label="转" value={data.stats.share} />
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="ml-auto text-[12px] font-medium text-brand transition hover:text-brand-dark"
              >
                重新解析
              </button>
            )}
          </div>

          {isVideo ? (
            <DownloadBar
              main={video.main}
              original={video.original}
              gears={video.gears}
              directMain={data.direct?.main ?? null}
              directGears={data.direct?.gears ?? []}
            />
          ) : (
            <>
              <DownloadBar
                main={current?.url ?? null}
                original={current?.original ?? null}
                gears={[]}
                primaryLabel={`保存第 ${idx + 1} 张原图`}
                copyLabel="复制图片直链"
                directMain={
                  data.direct?.imageOriginals?.[idx] ??
                  data.direct?.images?.[idx] ??
                  null
                }
                directGears={[
                  ...(data.direct?.images?.[idx]
                    ? [{ label: '高清 jpg', url: data.direct.images[idx] }]
                    : []),
                  ...(data.direct?.imageOriginals?.[idx]
                    ? [{ label: '原始 jpg', url: data.direct.imageOriginals[idx] }]
                    : []),
                  ...(current?.live
                    ? [{ label: '实况 mp4', url: current.live }]
                    : []),
                ]}
              />
              {current?.live && (
                <div className="flex flex-wrap items-center gap-2 rounded-[12px] bg-inset px-3 py-2">
                  <span className="rounded-full bg-fill px-2 py-0.5 text-[10.5px] font-medium text-ink">
                    实况
                  </span>
                  <span className="min-w-0 flex-1 text-[11.5px] text-muted">
                    这张带一段动态视频，单存图会丢动效
                  </span>
                  <button
                    type="button"
                    onClick={() => saveLive(current, idx)}
                    className="shrink-0 rounded-full bg-[var(--btn-bg)] px-3 py-1 text-[11.5px] font-medium text-[var(--btn-fg)] transition hover:bg-[var(--btn-bg-hover)]"
                  >
                    保存实况（图 + 视频）
                  </button>
                  <a
                    href={current.live ?? '#'}
                    download
                    className="shrink-0 text-[11.5px] font-medium text-brand transition hover:text-brand-dark"
                  >
                    只下 mp4
                  </a>
                </div>
              )}

              <MediaGrid
                images={images}
                active={idx}
                onSelect={setActiveImage}
              />
            </>
          )}
          </div>

          {data.music?.url && (
            <div className="flex items-center gap-2 rounded-[12px] bg-inset px-3 py-2">
              <span className="text-[12px] text-muted-2">音频</span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                {data.music.title || '原声'}
              </span>
              <a
                href={data.music.url}
                download
                className="shrink-0 rounded-full bg-fill px-3 py-1 text-[11.5px] font-medium text-ink transition hover:bg-fill-hover"
              >
                下载
              </a>
            </div>
          )}
        </div>
      </div>
    </GlassPanel>
    </motion.div>
  );
}
