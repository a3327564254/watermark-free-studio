'use client';

import { cn } from '@/lib/cn';
import type { MediaImage } from '@/lib/types';
import { SafeImage } from '@/components/parse/SafeImage';

/**
 * 图集缩略条（受控）：点哪张由父组件决定，预览跟着换。
 */
export function MediaGrid({
  images,
  active,
  onSelect,
}: {
  images: MediaImage[];
  active: number;
  onSelect: (index: number) => void;
}) {
  if (images.length === 0) return null;

  const idx = Math.min(active, images.length - 1);
  const current = images[idx];

  return (
    <div className="space-y-2">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {images.map((img, i) => (
          <button
            key={`${img.url}-${i}`}
            type="button"
            onClick={() => onSelect(i)}
            title={`第 ${i + 1} 张`}
            className={cn(
              'relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] bg-fill transition',
              i === idx
                ? 'ring-2 ring-brand'
                : 'opacity-60 hover:opacity-100'
            )}
          >
            <SafeImage
              sources={[img.url, img.original]}
              index={i + 1}
              eager
              className="absolute inset-0 h-full w-full object-cover"
            />

            {img.live && (
              <span className="absolute left-0.5 top-0.5 rounded bg-black/70 px-1 py-px font-mono text-[8.5px] leading-none text-white backdrop-blur">
                LIVE
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-2">
        <span>
          共 {images.length} 张 · 当前第 {idx + 1} 张
        </span>
        {current.live && (
          <>
            <span>·</span>
            <a
              href={current.live}
              download
              className="font-medium text-brand transition hover:text-brand-dark"
            >
              这张有实况视频
            </a>
          </>
        )}
      </div>
    </div>
  );
}
