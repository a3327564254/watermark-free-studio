'use client';

import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * 文案块：面向普通用户，展示作品标题 + 完整文案，一键复制。
 * 复制的是原始文案（含换行、话题标签），不是标题。
 */
export function CaptionBlock({
  title,
  desc,
}: {
  title: string;
  desc: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const text = useMemo(() => (desc ?? '').trim(), [desc]);
  const head = useMemo(() => (title ?? '').trim(), [title]);
  // 标题已经等于首行时，正文里去掉重复的那一行，避免同一句话看两遍
  const body = useMemo(() => {
    if (!text) return '';
    if (head && text.startsWith(head)) {
      return text.slice(head.length).replace(/^[\s\n]+/, '');
    }
    return text;
  }, [text, head]);

  const copyText = body || head || text;
  const long = body.length > 88 || body.split('\n').length > 3;

  const copy = useCallback(async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = copyText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, [copyText]);

  if (!head && !body) return null;

  return (
    <div className="rounded-[14px] border border-hair bg-fill p-4">
      {head && (
        <h3 className="tight text-[15.5px] font-semibold leading-snug text-ink">
          {head}
        </h3>
      )}

      {body && (
        <p
          className={cn(
            'mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.75] text-muted',
            !expanded && long && 'line-clamp-3'
          )}
        >
          {body}
        </p>
      )}

      <div className="mt-3 flex items-center gap-3">
        {long && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[12.5px] font-medium text-brand transition hover:text-brand-dark"
          >
            {expanded ? '收起' : '展开全文'}
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          className={cn(
            'ml-auto inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition',
            copied
              ? 'bg-[#e8f7ec] text-[#1d8f3c] dark:bg-[#0f3d20] dark:text-[#4ade80]'
              : 'bg-fill text-ink hover:bg-fill-hover'
          )}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
            {copied ? (
              <path
                d="M5 12.5l4.5 4.5L19 7"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <>
                <rect
                  x="9"
                  y="9"
                  width="11"
                  height="11"
                  rx="2.6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="M15 5.5H6.5A1.5 1.5 0 0 0 5 7v8.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </>
            )}
          </svg>
          {copied ? '已复制' : '复制文案'}
        </button>
      </div>
    </div>
  );
}
