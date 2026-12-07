'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * 会自己换源的图。
 * 小红书同一张图在 qc / bd / hw / ci 几个域名都有副本，代理偶尔 502；
 * 这里按顺序退，全挂才显示占位——总比空白好。
 */
export function SafeImage({
  sources,
  className,
  wrapperClassName,
  index,
  eager = false,
}: {
  sources: (string | null | undefined)[];
  className?: string;
  wrapperClassName?: string;
  /** 图集第几张，用于占位上的数字 */
  index?: number;
  /** 缩略图条在横向滚动容器里，iOS Safari 对 lazy 图会一直不加载，这些要 eager */
  eager?: boolean;
}) {
  const list = sources.filter((s): s is string => Boolean(s));
  const [cursor, setCursor] = useState(0);
  const [dead, setDead] = useState(false);

  // 换了一条笔记就重置
  useEffect(() => {
    setCursor(0);
    setDead(false);
  }, [list[0]]);

  const src = list[cursor];

  if (!src || dead) {
    // 占位可点：点一下把游标打回 0 重试整条候选链
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setCursor(0);
          setDead(false);
        }}
        title={list.length === 0 ? '这张没有拿到图片地址' : '图片没加载出来，点一下重试'}
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-1 bg-fill text-muted-2',
          className
        )}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {index != null && (
          <span className="font-mono text-[10px] leading-none">{index}</span>
        )}
      </button>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      onError={() => {
        if (cursor + 1 < list.length) setCursor(cursor + 1);
        else setDead(true);
      }}
      className={cn(wrapperClassName, className)}
    />
  );
}
