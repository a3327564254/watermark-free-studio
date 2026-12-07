'use client';

import { useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';

/**
 * Bento 卡：motion 驱动入场（按 index 依次上浮），
 * 鼠标移动时把位置写进 --mx/--my，外层 CSS 画一团跟随光斑。
 */
export function BentoCard({
  children,
  className,
  index = 0,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, []);

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-70px' }}
      transition={{
        duration: 0.55,
        delay: Math.min(index, 5) * 0.07,
        ease: [0.16, 1, 0.3, 1],
      }}
      className={cn(
        'bento-card group relative flex flex-col overflow-hidden rounded-[20px] border border-hair bg-card p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-6',
        className
      )}
    >
      {children}
    </motion.div>
  );
}
