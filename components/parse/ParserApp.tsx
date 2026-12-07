'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GlassPanel } from '@/components/glass/GlassPanel';
import { ResultCard } from '@/components/parse/ResultCard';
import { ResultSkeleton } from '@/components/parse/ResultSkeleton';
import { UrlForm } from '@/components/parse/UrlForm';
import type { ParseResponse } from '@/lib/types';

/** 错误提示只用大白话，不带任何技术词 */
const ERROR_HINT: Record<string, string> = {
  UNSUPPORTED: '这个平台暂不支持，目前支持抖音和小红书。',
  NOT_FOUND: '作品可能被删了，或者链接没复制全，重新复制一次试试。',
  PRIVATE: '这条作品是私密的，作者没公开，拿不到。',
  RISK_CONTROL: '平台临时风控了，等一两分钟再点一次解析就好。',
  UPSTREAM_ERROR: '平台那边抖了一下，再点一次解析。',
  BAD_REQUEST: '链接格式不太对，确认是分享出来的那条链接。',
};

export function ParserApp() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ParseResponse | null>(null);
  const [lastUrl, setLastUrl] = useState<string | null>(null);

  const run = useCallback(async (url: string) => {
    setLoading(true);
    setData(null);
    setLastUrl(url);
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const json = (await res.json()) as ParseResponse;
      setData(json);
    } catch (e) {
      setData({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: e instanceof Error ? e.message : '网络不太行，重试一下',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // ?url=... 直接开解析：方便分享结果页，也方便自己截图验证
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const q = new URLSearchParams(window.location.search).get('url');
    if (!q) return;

    void run(q.trim());

    // 用完就从地址栏抹掉：不然刷新一次就重解析一次，用户会以为页面抽风。
    // 分享出去的第一下仍然有效，打开后地址自动变干净。
    const clean = new URL(window.location.href);
    clean.searchParams.delete('url');
    window.history.replaceState(
      null,
      '',
      clean.pathname + (clean.search ? clean.search : '') + clean.hash
    );
  }, [run]);

  return (
    <div className="space-y-5">
      <UrlForm onSubmit={run} loading={loading} initial={lastUrl} />

      {loading && <ResultSkeleton />}

      {data && !data.ok && (
        <GlassPanel
          className="animate-rise w-full p-5 text-left"
          intensity="lg"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ff9f0a]/15 text-[12px] font-semibold text-[#ffb340]">
              !
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-ink">没拿到结果</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                {ERROR_HINT[data.code] ?? data.message}
              </p>
              {lastUrl && (
                <button
                  type="button"
                  onClick={() => run(lastUrl)}
                  className="mt-3 min-h-[36px] rounded-full bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-dark"
                >
                  再试一次
                </button>
              )}
            </div>
          </div>
        </GlassPanel>
      )}

      {data && data.ok && (
        <ResultCard
          data={data}
          onRefresh={lastUrl ? () => run(lastUrl) : undefined}
          sourceUrl={lastUrl}
        />
      )}
    </div>
  );
}
