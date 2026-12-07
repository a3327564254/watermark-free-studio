'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/cn';

type Tone = 'ok' | 'info' | 'err';

interface ToastItem {
  id: number;
  title: string;
  desc?: string;
  tone: Tone;
}

type Push = (title: string, opts?: { desc?: string; tone?: Tone }) => void;

const ToastCtx = createContext<Push>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

const TONE: Record<Tone, { ring: string; icon: string; d: string }> = {
  ok: {
    ring: 'text-[#1d8f3c] dark:text-[#4ade80]',
    icon: 'bg-[#e8f7ec] dark:bg-[#0f3d20]',
    d: 'M5 12.5l4.5 4.5L19 7',
  },
  info: {
    ring: 'text-brand',
    icon: 'bg-fill',
    d: 'M12 8v5m0 3.2v.2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  },
  err: {
    ring: 'text-[#b25000] dark:text-[#ffb340]',
    icon: 'bg-[#ff9f0a]/15',
    d: 'M12 8v5m0 3.2v.2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  },
};

/**
 * 轻量 toast：底部居中弹一条，2.6 秒自动收。
 * 起源是 ForgeUI 那套 Notify System 的思路——只在动作真的完成时说话，
 * 不做「加载中」这种噪音。
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const seed = useRef(0);

  useEffect(() => setMounted(true), []);

  const push = useCallback<Push>((title, opts) => {
    const id = ++seed.current;
    setItems((prev) => [
      ...prev.slice(-2),
      { id, title, desc: opts?.desc, tone: opts?.tone ?? 'ok' },
    ]);
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      {mounted &&
        createPortal(
          <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[90] flex flex-col items-center gap-2 px-4">
            <AnimatePresence initial={false}>
            {items.map((t) => {
              const tone = TONE[t.tone];
              return (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className={cn(
                    'pointer-events-auto flex w-full max-w-[360px] items-start gap-2.5 rounded-[14px] border border-hair bg-card px-3.5 py-3',
                    'shadow-[0_18px_50px_-18px_rgba(0,0,0,0.35)]'
                  )}
                  role="status"
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                      tone.icon
                    )}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      className={tone.ring}
                    >
                      <path
                        d={tone.d}
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium leading-snug text-ink">
                      {t.title}
                    </p>
                    {t.desc && (
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                        {t.desc}
                      </p>
                    )}
                  </div>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>,
          document.body
        )}
    </ToastCtx.Provider>
  );
}
