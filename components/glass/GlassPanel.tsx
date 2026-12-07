import { cn } from '@/lib/cn';

type Intensity = 'sm' | 'md' | 'lg' | 'xl';

/**
 * 苹果 Pro 深色卡片：深灰实心面 + 一条细描边，不用磨砂玻璃。
 * Apple 的层次靠"灰阶差 + 留白"，不靠透明度堆叠。
 */
const SURFACE: Record<Intensity, string> = {
  sm: 'bg-card border-hair',
  md: 'bg-card border-hair',
  lg: 'bg-card border-hair shadow-[0_18px_60px_-30px_rgba(0,0,0,0.9)]',
  xl: 'bg-card border-hair shadow-[0_30px_90px_-40px_rgba(0,0,0,1)]',
};

export function GlassPanel({
  children,
  className,
  intensity = 'md',
  interactive = false,
}: {
  children: React.ReactNode;
  className?: string;
  intensity?: Intensity;
  /** 保留旧签名 */
  edge?: boolean;
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[18px] border',
        SURFACE[intensity],
        interactive &&
          'transition-[border-color,transform] duration-300 hover:border-hair-strong',
        className
      )}
    >
      {children}
    </div>
  );
}

/** 卡片里的次级容器：比卡片再暗一档 */
export function GlassInset({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('rounded-[12px] bg-inset border border-hair', className)}
    >
      {children}
    </div>
  );
}
