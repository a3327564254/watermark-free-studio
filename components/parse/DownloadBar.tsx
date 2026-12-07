'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CopyButton } from '@/components/ui/CopyButton';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { MediaGear } from '@/lib/types';

/**
 * 下载条：主按钮走"原画"，气泡里是各档码率。
 * 气泡用 Portal 挂到 body，避免被结果卡的 overflow-hidden 裁掉；
 * 下方空间不够时自动往上弹。
 */
export function DownloadBar({
  main,
  original,
  gears,
  directMain,
  directGears,
  primaryLabel = '保存无水印视频',
  copyLabel = '复制直链',
}: {
  main: string | null;
  original: string | null;
  gears: MediaGear[];
  directMain: string | null;
  directGears: { label: string; url: string }[];
  primaryLabel?: string;
  copyLabel?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const toast = useToast();
  const primary = original ?? main;

  // 同分辨率只留码率最高那档，避免「1080P」出现两次看着像 bug
  const uniqueGears = useMemo(() => {
    const seen = new Map<string, MediaGear>();
    for (const g of [...gears].sort((a, b) => b.bitrate - a.bitrate)) {
      if (!seen.has(g.label)) seen.set(g.label, g);
    }
    return [...seen.values()].sort((a, b) => b.bitrate - a.bitrate);
  }, [gears]);

  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(
    null
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const place = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const menuH = Math.min(uniqueGears.length * 44 + 10, 320);
    const below = window.innerHeight - r.bottom - 16;
    const up = below < menuH;
    // 菜单宽度 250，靠右边时往左推，别冲出视口
    const left = Math.min(r.left, window.innerWidth - 250 - 12);
    setPos({ top: up ? r.top - 8 : r.bottom + 8, left: Math.max(12, left), up });
  }, [uniqueGears.length]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      setPos(null);
      return;
    }
    place();
    setOpen(true);
  };

  // 位置算好再画，避免第一帧闪一下
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  // 点外面 / 滚动 / 改窗口大小都收起，避免气泡跟按钮脱位
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
      setPos(null);
    };
    const onScroll = () => {
      setOpen(false);
      setPos(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const menu =
    open && pos
      ? createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              transform: pos.up ? 'translateY(-100%)' : undefined,
            }}
            className={cn(
              'pop-bubble z-[80] w-[250px] overflow-hidden rounded-[14px] border border-hair bg-card p-1',
              'shadow-[0_18px_50px_-14px_rgba(0,0,0,0.35)]',
              pos.up ? 'origin-bottom-left' : 'origin-top-left'
            )}
          >
            <div className="max-h-[300px] overflow-y-auto">
              {uniqueGears.map((g, i) => (
                <a
                  key={`${g.url}-${i}`}
                  href={g.url}
                  download
                  onClick={() => {
                    setOpen(false);
                    setPos(null);
                  }}
                  className={cn(
                    'flex min-h-[40px] items-center justify-between gap-3 rounded-[9px] px-2.5 py-2 text-[12.5px] transition hover:bg-fill',
                    i === 0 ? 'text-ink' : 'text-muted'
                  )}
                >
                  <span className="flex items-center gap-2">
                    {g.label}
                    {i === 0 && (
                      <span className="rounded-full bg-fill px-1.5 py-px text-[9.5px] font-medium text-ink">
                        最高
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-2">
                    {g.width && g.height
                      ? `${g.width}×${g.height}`
                      : g.bitrate
                        ? `${(g.bitrate / 1000).toFixed(0)} kbps`
                        : ''}
                  </span>
                </a>
              ))}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={primary ?? '#'}
          download
          onClick={() =>
            toast('开始下载', {
              desc: primaryLabel,
              tone: 'info',
            })
          }
          className={cn(
            'inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--btn-bg)] px-4 text-[13px] font-medium text-[var(--btn-fg)]',
            'transition hover:bg-[var(--btn-bg-hover)] active:scale-[0.98]',
            !primary && 'pointer-events-none opacity-40'
          )}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3.5v11m0 0l4.2-4.2M12 14.5L7.8 10.3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M4.5 17.5v1.8A1.7 1.7 0 0 0 6.2 21h11.6a1.7 1.7 0 0 0 1.7-1.7v-1.8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          {primaryLabel}
        </a>

        {uniqueGears.length > 1 && (
          <button
            ref={btnRef}
            type="button"
            onClick={toggle}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-fill px-3.5 text-[13px] font-medium text-ink transition hover:bg-fill-hover',
              open && 'ring-2 ring-brand/30'
            )}
          >
            清晰度
            <span className="font-mono text-[10.5px] text-muted-2">
              {uniqueGears.length}
            </span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              className={cn('transition-transform', open && 'rotate-180')}
            >
              <path
                d="M6 9l6 6 6-6"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        <CopyButton text={directMain} label={copyLabel} />

        {directGears.length > 1 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="ml-auto shrink-0 text-[12px] font-medium text-brand transition hover:text-brand-dark"
          >
            {showAll ? '收起直链' : `全部直链 ${directGears.length}`}
          </button>
        )}
      </div>

      {showAll && directGears.length > 1 && (
        <div className="space-y-1.5">
          {directGears.map((g, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-[9px] bg-inset px-2.5 py-1.5"
            >
              <span className="w-[4.4rem] shrink-0 font-mono text-[11px] text-muted-2">
                {g.label}
              </span>
              <code className="min-w-0 flex-1 truncate text-[11px] text-muted">
                {g.url}
              </code>
              <CopyButton
                text={g.url}
                label="复制"
                className="min-h-0 px-2 py-1 text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {mounted && menu}
    </div>
  );
}
