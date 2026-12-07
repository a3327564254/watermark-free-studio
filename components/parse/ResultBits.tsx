'use client';

import { useState } from 'react';
import type { UnifiedMedia } from '@/lib/types';
import { cn } from '@/lib/cn';

const PLATFORM_META: Record<string, { label: string; tone: string }> = {
  douyin: {
    label: '抖音',
    tone: 'text-ink bg-fill',
  },
  xiaohongshu: {
    label: '小红书',
    tone: 'text-[#d81e3f] bg-[#ff375f]/[0.1] dark:text-[#ff9db0] dark:bg-[#ff375f]/[0.16]',
  },
  kuaishou: {
    label: '快手',
    tone: 'text-[#a15a00] bg-[#ff9f0a]/[0.12] dark:text-[#ffc48a] dark:bg-[#ff9f0a]/[0.16]',
  },
  bilibili: {
    label: 'B站',
    tone: 'text-[#0a63a8] bg-[#0a84ff]/[0.12] dark:text-[#8fc7ff] dark:bg-[#0a84ff]/[0.18]',
  },
};

const FALLBACK = {
  label: '未知',
  tone: 'text-muted bg-fill',
};

export function PlatformChip({
  platform,
  className,
}: {
  platform: string;
  className?: string;
}) {
  const meta = PLATFORM_META[platform] ?? FALLBACK;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1',
        'text-[12px] font-medium',
        meta.tone,
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {meta.label}
    </span>
  );
}

export function StatPill({ label, value }: { label: string; value: number }) {
  const fmt = (n: number) =>
    n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n);
  return (
    <span className="inline-flex items-baseline gap-1 text-[12px] text-muted-2">
      <span className="font-mono text-[12.5px] font-medium text-ink tabular-nums">
        {fmt(value)}
      </span>
      {label}
    </span>
  );
}

export function ImageTile({
  src,
  original,
  index,
  total,
}: {
  src: string;
  original?: string | null;
  index: number;
  total: number;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <a
      href={original || src}
      target="_blank"
      rel="noreferrer"
      className="group relative block overflow-hidden rounded-[12px] border border-hair
                 bg-fill transition duration-300 hover:border-hair-strong"
    >
      {!loaded && <div className="shimmer absolute inset-0" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={cn(
          'aspect-[3/4] w-full object-cover transition duration-500',
          loaded ? 'opacity-100' : 'opacity-0',
          'group-hover:scale-[1.02]'
        )}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition group-hover:opacity-100">
        <span className="font-mono text-[11px] text-white/85">
          {index + 1}/{total}
        </span>
        {original && <span className="text-[10.5px] text-white/70">原图</span>}
      </div>
    </a>
  );
}

export function mediaSummary(media: UnifiedMedia): string {
  const parts: string[] = [];
  if (media.media.video?.main) parts.push('视频 1');
  if (media.media.images?.length) parts.push(`图 ${media.media.images.length}`);
  if (media.music?.url) parts.push('音频 1');
  return parts.join(' · ') || '无媒体';
}
