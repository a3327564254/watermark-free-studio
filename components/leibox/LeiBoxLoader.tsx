'use client';

import { useEffect, useRef } from 'react';
import { AiImageGeneration } from './ai-generating/AiImageGeneration';

/**
 * LeiBox · 点阵加载（ai-generating）
 * 双焦点驱动 20×20 点阵呼吸，用作「正在解析」的等待反馈。
 * 组件本身写死了浅色点阵，这里按当前主题覆盖点色，暗色下才看得见。
 * 来源：https://leibox.pantoria.cn/docs/animations/ai-generating
 */
/* 组件自带一个浅灰 .card 底板和一行英文标题，这里拆掉，只留点阵，
   点色按主题给，暗色下才不会整块发白。 */
const BASE = `
.motion-body { --bg-primary: transparent; background-color: transparent !important; }
.card { background-color: transparent !important; box-shadow: none !important; }
.title { display: none !important; }
`;
const LIGHT = `${BASE}
.motion-body { --dot-base: #d2d2d7; --dot-base-rgb: 210,210,215; --dot-active-rgb: 120,120,128; }`;
const DARK = `${BASE}
.motion-body { --dot-base: #3a3a3c; --dot-base-rgb: 58,58,60; --dot-active-rgb: 200,200,210; }`;

export function LeiBoxLoader({
  className,
  height = 148,
}: {
  className?: string;
  height?: number;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const apply = () => {
      const surface = host.current?.querySelector(
        '[data-motion-surface]'
      ) as HTMLElement | null;
      const root = surface?.shadowRoot;
      if (!root) return;
      let skin = root.querySelector('style[data-theme-skin]') as HTMLStyleElement | null;
      if (!skin) {
        skin = document.createElement('style');
        skin.dataset.themeSkin = '1';
        root.appendChild(skin);
      }
      skin.textContent = document.documentElement.classList.contains('dark')
        ? DARK
        : LIGHT;
    };

    const timer = setTimeout(apply, 0);
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => {
      clearTimeout(timer);
      mo.disconnect();
    };
  }, []);

  return (
    <div ref={host} className={className} aria-hidden>
      <AiImageGeneration options={{ height }} />
    </div>
  );
}
