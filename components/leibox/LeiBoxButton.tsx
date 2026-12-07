'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { mountTactilePushButton } from './tactile-push-button/TactilePushButtonEngine.js';
import type { MotionController } from './tactile-push-button/motion-runtime';

/**
 * LeiBox · 立体按压按钮（tactile-push-button）
 * 社区投稿：少荃（抖音 宝龙体育优品小铺）。
 * 原版是七层内阴影 + 135° 渐变的拟物金属面；这里把表面全部压平，
 * 换成 Apple 官网的纯色胶囊（#0071e3 → hover #0077ed，按下 scale 0.97），
 * 只保留引擎的状态机与按压手感。
 * 来源：https://leibox.pantoria.cn/docs/animations/tactile-push-button
 */
const SKIN = `
.motion-body {
  background: transparent !important;
  font-size: 0 !important;
  height: auto !important;
  min-height: 0 !important;
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 引擎默认按 available/config.width 等比缩放（responsive:false），
   在 70px 的按钮位上会缩到 0.1 倍，肉眼只剩一个点。这里按 1:1 还原。 */
.motion-frame {
  width: 100% !important;
  height: auto !important;
  min-height: 0 !important;
  transform: none !important;
}

.tactile-button {
  --button-font-size: 15px;
  --button-padding-x: 1.6em;
  --button-padding-y: 0.74em;
  --button-press-scale: 0.97;
  font-family: inherit;
  width: 100%;
  border-radius: 980px;
  background: var(--btn-bg, #1d1d1f) !important;
}

/* 抹掉拟物投影 */
.tactile-button,
.tactile-button:hover { box-shadow: none !important; }
.tactile-button .button-outer,
.tactile-button:hover .button-outer { box-shadow: none !important; }

/* 抹掉渐变与七层内阴影，只留纯色 */
.tactile-button .button-inner,
.tactile-button:hover .button-inner {
  background-image: none !important;
  background-color: var(--btn-bg, #1d1d1f) !important;
  box-shadow: none !important;
  clip-path: inset(0 0 0 0 round 980px) !important;
  border-radius: 980px;
  transition: background-color 0.18s ease, transform 0.14s ease !important;
}
.tactile-button:hover .button-inner { background-color: var(--btn-bg-hover, #000) !important; }
.tactile-button:active .button-inner { background-color: var(--btn-bg-hover, #000) !important; }

/* 文字：白，无渐变文字填充 */
.tactile-button .button-inner > span {
  background-image: none !important;
  -webkit-background-clip: border-box !important;
  background-clip: border-box !important;
  -webkit-text-fill-color: var(--btn-fg, #fff) !important;
  color: var(--btn-fg, #fff) !important;
  font-weight: 500;
  letter-spacing: -0.005em;
  white-space: nowrap;
}

/* 禁用态：Apple 的深灰底 + 灰字，而不是整块半透明 */
:host([data-disabled="true"]) .tactile-button,
:host([data-disabled="true"]) .tactile-button .button-inner,
:host([data-disabled="true"]) .tactile-button:hover .button-inner {
  background-color: var(--fill) !important;
}
:host([data-disabled="true"]) .tactile-button .button-inner > span {
  -webkit-text-fill-color: var(--muted-2) !important;
  color: var(--muted-2) !important;
}
`;

export function LeiBoxButton({
  label,
  onClick,
  disabled = false,
  className,
  fullWidth = false,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  fullWidth?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const ctrl = useRef<MotionController | null>(null);

  useEffect(() => {
    const inst = mountTactilePushButton(host.current!);
    ctrl.current = inst;

    const skin = document.createElement('style');
    skin.textContent = SKIN;
    inst.root.appendChild(skin);

    return () => {
      inst.destroy();
      ctrl.current = null;
    };
  }, []);

  useEffect(() => {
    const root = ctrl.current?.root;
    if (!root) return;
    const text = root.querySelector('.button-inner > span');
    if (text) text.textContent = label;
    const btn = root.querySelector('.tactile-button') as HTMLElement | null;
    if (btn) {
      btn.style.pointerEvents = disabled ? 'none' : 'auto';
      btn.style.cursor = disabled ? 'default' : 'pointer';
    }
    if (host.current) {
      host.current.dataset.disabled = String(disabled);
    }
  }, [label, disabled]);

  return (
    <div
      ref={host}
      onClick={disabled ? undefined : onClick}
      data-disabled={String(disabled)}
      className={cn(
        'leibox-btn select-none',
        fullWidth ? 'w-full sm:w-auto' : 'inline-block',
        className
      )}
      data-motion-component="tactile-push-button"
    />
  );
}
