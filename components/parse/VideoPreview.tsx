'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { SafeImage } from '@/components/parse/SafeImage';

/**
 * 无原生控件的预览器。
 * 原生 controls 在 236px 宽的缩略区里既丑又抢焦点，这里自己画一层：
 * 点击播放/暂停、底栏进度条可拖、时长与静音。
 */
export function VideoPreview({
  src,
  poster,
  ratio,
  aspect,
  maxHeight = 'min(64svh, 520px)',
  className,
}: {
  src: string | null;
  poster: string | null;
  ratio?: 'portrait' | 'landscape';
  /** 宽/高，来自最高档位的真实分辨率；给了就按它算容器比例，避免横屏视频塞进竖容器留黑边 */
  aspect?: number;
  /** 预览容器的最大高度。手机上要留出操作条的位，桌面可以放大 */
  maxHeight?: number | string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => setPlaying(false));
    else v.pause();
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setCur(v.currentTime);
    const onMeta = () => setDur(Number.isFinite(v.duration) ? v.duration : 0);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('loadedmetadata', onMeta);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('loadedmetadata', onMeta);
    };
  }, [src]);

  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s <= 0) return '0:00';
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  // 容器比例优先跟真实分辨率走；夹在 0.5（超窄竖屏）到 1.9（宽横屏）之间，免得布局崩
  const boxRatio =
    aspect && Number.isFinite(aspect) && aspect > 0
      ? Math.min(1.9, Math.max(0.56, aspect))
      : ratio === 'landscape'
        ? 16 / 9
        : 3 / 4;

  // 竖屏 9:16 在窄栏里会顶到 400px 以上，把卡片整个撑高；用视口高度压一下上限，
  // 手机上保证下面的下载按钮还能露出来
  const boxStyle = {
    aspectRatio: String(boxRatio),
    maxHeight,
  } as const;

  if (!src) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[14px] border border-hair bg-inset',
          className
        )}
        style={boxStyle}
      >
        <span className="text-[12.5px] text-muted-2">该作品没有视频流</span>
      </div>
    );
  }

  const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-[14px] bg-black',
        className
      )}
      style={boxStyle}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        // 抖音 CDN 只校验 Referer：不发 Referer 就 200，发了无关域名就 403。
        // 这样播放走平台 CDN，不经过我们的代理，省服务器带宽。
        // 注意不能加 crossOrigin，抖音没给 CORS 头，加了反而加载失败。
        {...({ referrerPolicy: 'no-referrer' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
        playsInline
        muted={muted}
        preload="metadata"
        onClick={toggle}
        className="h-full w-full cursor-pointer bg-black object-contain"
      />

      {/* 封面层：poster 属性加载失败时浏览器什么都不显示，这里自己画一层 */}
      {!playing && poster && (
        <SafeImage
          sources={[poster]}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* 未播放时的中央按钮 */}
      {!playing && (
        <button
          type="button"
          onClick={toggle}
          aria-label="播放"
          className="absolute inset-0 flex items-center justify-center bg-black/25 transition hover:bg-black/15"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.22] bg-white/[0.12] backdrop-blur-xl backdrop-saturate-150 transition group-hover:scale-105 group-hover:bg-white/[0.18]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
              <path d="M9 6.5l9 5.5-9 5.5V6.5z" fill="white" fillOpacity="0.92" />
            </svg>
          </span>
        </button>
      )}

      {/* 底栏：进度 + 时间 + 静音。不播放时淡出 */}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent',
          'px-2.5 pb-2.5 pt-7 transition-opacity duration-300',
          playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
      >
        <div className="mb-1.5 flex items-center gap-2">
          <span className="font-mono text-[10px] tabular-nums text-white/60">
            {fmt(cur)}
          </span>
          <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/85"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-white/35">
            {fmt(dur)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? '暂停' : '播放'}
            className="rounded-md p-1 text-white/65 transition hover:bg-white/[0.12] hover:text-white"
          >
            {playing ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <rect x="7" y="6" width="3.4" height="12" rx="1" fill="currentColor" />
                <rect x="13.6" y="6" width="3.4" height="12" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <path d="M9 6.5l9 5.5-9 5.5V6.5z" fill="currentColor" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? '开声音' : '静音'}
            className="rounded-md p-1 text-white/55 transition hover:bg-white/[0.12] hover:text-white"
          >
            {muted ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 10v4h3l4 3V7l-4 3H4z"
                  fill="currentColor"
                  fillOpacity="0.9"
                />
                <path
                  d="M15.5 9.5l4 5m0-5l-4 5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 10v4h3l4 3V7l-4 3H4z"
                  fill="currentColor"
                  fillOpacity="0.9"
                />
                <path
                  d="M15 9.2a4 4 0 0 1 0 5.6M17.3 7a7 7 0 0 1 0 10"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0 rounded-[14px]" />
    </div>
  );
}
