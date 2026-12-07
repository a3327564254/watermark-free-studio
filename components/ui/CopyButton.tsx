'use client';

import { useCallback, useState } from 'react';
import { cn } from '@/lib/cn';
import { useToast } from '@/components/ui/Toast';

export function CopyButton({
  text,
  label = '复制直链',
  className,
}: {
  text: string | null;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const copy = useCallback(async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 无剪贴板权限时的兜底
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    toast(label === '复制' ? '已复制' : `${label}成功`, { desc: '可以直接粘到别处' });
    setTimeout(() => setCopied(false), 1600);
  }, [text, label, toast]);

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!text}
      className={cn(
        'inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-fill px-3.5',
        'text-[13px] font-medium text-ink transition hover:bg-fill-hover',
        'disabled:cursor-not-allowed disabled:opacity-40',
        copied && 'bg-[#e8f7ec] text-[#1d8f3c] hover:bg-[#dff3e6] dark:bg-[#0f3d20] dark:text-[#4ade80] dark:hover:bg-[#0f3d20]',
        className
      )}
    >
      {copied ? (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 12.5l5 5L20 6.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
          <rect
            x="9"
            y="9"
            width="11"
            height="11"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.7"
          />
          <path
            d="M15 6.5A2.5 2.5 0 0 0 12.5 4H6.5A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      )}
      {copied ? '已复制' : label}
    </button>
  );
}
