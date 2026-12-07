'use client';

import { GlassPanel } from '@/components/glass/GlassPanel';
import { LeiBoxLoader } from '@/components/leibox/LeiBoxLoader';

/**
 * 解析等待态：LeiBox 点阵加载 + 一句人话。
 */
export function ResultSkeleton() {
  return (
    <GlassPanel className="animate-rise p-0" intensity="lg">
      <div className="flex flex-col items-center justify-center gap-1 px-6 py-6">
        <div className="w-full max-w-[300px] rounded-[12px] bg-inset px-4 py-2">
          <LeiBoxLoader height={92} />
        </div>
        <p className="mt-2.5 text-[14px] font-medium text-ink">正在去水印…</p>
        <p className="text-[12px] text-muted-2">通常 1～3 秒</p>
      </div>
    </GlassPanel>
  );
}
