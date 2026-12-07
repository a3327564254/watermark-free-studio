'use client';

import { useCallback, useEffect, useState } from 'react';
import { LeiBoxButton } from '@/components/leibox/LeiBoxButton';

const SAMPLES = [
  { label: '抖音示例', url: 'https://v.douyin.com/L4NpDJ6/' },
  { label: '小红书图集', url: 'https://xhslink.cn/o/4OdWYCxfMVz' },
];

export function UrlForm({
  onSubmit,
  loading,
  initial,
}: {
  onSubmit: (url: string) => void;
  loading: boolean;
  initial?: string | null;
}) {
  const [value, setValue] = useState(initial ?? '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (initial) setValue(initial);
  }, [initial]);

  const submit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      const v = value.trim();
      if (!v || loading) return;
      onSubmit(v);
    },
    [value, loading, onSubmit]
  );

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-[560px]">
      {/* 胶囊输入条：整条一个圆角，按钮嵌在右端 */}
      <div
        className={
          'flex items-center gap-2 rounded-[999px] border border-hair bg-card py-1.5 pl-5 pr-1.5 transition-shadow duration-300 ' +
          (focused
            ? 'shadow-[0_12px_44px_-14px_rgba(0,0,0,0.3)]'
            : 'shadow-[0_8px_30px_-18px_rgba(0,0,0,0.25)]')
        }
      >
        <span className="shrink-0 text-muted-2" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M10.6 13.4a3.5 3.5 0 0 0 5 0l3.2-3.2a3.5 3.5 0 0 0-5-5l-1.5 1.5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <path
              d="M13.4 10.6a3.5 3.5 0 0 0-5 0l-3.2 3.2a3.5 3.5 0 0 0 5 5l1.5-1.5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </span>

        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="粘贴分享链接，整段文案也行"
          spellCheck={false}
          autoComplete="off"
          inputMode="url"
          enterKeyHint="go"
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink
                     placeholder:text-muted-2 focus:outline-none"
        />

        {value && (
          <button
            type="button"
            onClick={() => setValue('')}
            className="shrink-0 rounded-full p-2 text-muted-2 transition hover:bg-fill hover:text-muted"
            aria-label="清空"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}

        <LeiBoxButton
          label={loading ? '解析中' : '解析'}
          disabled={loading || !value.trim()}
          onClick={() => submit()}
          className="shrink-0"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 text-[12px]">
        <span className="text-muted-2">试试</span>
        {SAMPLES.map((s) => (
          <button
            key={s.url}
            type="button"
            onClick={() => {
              setValue(s.url);
              onSubmit(s.url);
            }}
            disabled={loading}
            className="min-h-[28px] rounded-full border border-hair px-3 text-[12px] text-muted transition hover:border-hair-strong hover:text-ink disabled:opacity-40"
          >
            {s.label}
          </button>
        ))}
        <span className="text-muted-2">·</span>
        <span className="text-muted-2">整段文案里的链接会自动抠出来</span>
      </div>
    </form>
  );
}
