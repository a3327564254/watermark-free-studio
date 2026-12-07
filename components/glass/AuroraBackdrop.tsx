/**
 * 背景层。
 * LeiBox 的玻璃能立住，靠的是后面有连续的、低频的色块在动。
 * 这里给三团极光 + 一层 88px 网格 + 顶部压暗，全在 -z-10。
 */
export function AuroraBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#08080c]">
      <div
        className="absolute -left-[14%] -top-[26%] h-[60vmax] w-[60vmax] rounded-full
                   bg-[radial-gradient(circle,rgba(112,140,255,0.30),transparent_66%)]
                   blur-[100px] animate-[drift_30s_ease-in-out_infinite]"
      />
      <div
        className="absolute -right-[16%] top-[6%] h-[54vmax] w-[54vmax] rounded-full
                   bg-[radial-gradient(circle,rgba(255,84,124,0.26),transparent_66%)]
                   blur-[100px] animate-[drift_38s_ease-in-out_infinite_reverse]"
      />
      <div
        className="absolute -bottom-[24%] left-[24%] h-[48vmax] w-[48vmax] rounded-full
                   bg-[radial-gradient(circle,rgba(94,255,208,0.16),transparent_66%)]
                   blur-[100px] animate-[drift_46s_ease-in-out_infinite]"
      />

      <div
        className="absolute inset-0 opacity-[0.5]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),' +
            'linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
          backgroundSize: '88px 88px',
          maskImage:
            'radial-gradient(ellipse 85% 62% at 50% 18%, black, transparent 76%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 62% at 50% 18%, black, transparent 76%)',
        }}
      />

      <div className="absolute inset-x-0 top-0 h-[46vh] bg-gradient-to-b from-black/70 via-black/25 to-transparent" />

      {/* 极细噪点：纯渐变在暗色下会有 banding，这一层压掉 */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27120%27 height=%27120%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.9%27 numOctaves=%273%27/%3E%3C/filter%3E%3Crect width=%27120%27 height=%27120%27 filter=%27url(%23n)%27 opacity=%270.55%27/%3E%3C/svg%3E")',
        }}
      />
    </div>
  );
}
