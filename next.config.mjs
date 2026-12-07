/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 关掉左下角那个悬浮的 dev 指示器，截图和交付时干净
  devIndicators: false,
  // 用 127.0.0.1 或局域网 IP 打开时，dev 会把 /_next/* 当跨源资源；不显式放行
  // 就会出现样式与脚本 404、页面退化成纯文本。
  allowedDevOrigins: [
    '127.0.0.1',
    'localhost',
    '10.16.3.124',
    '*.local',
    // 手机通过临时隧道访问时的域名（localhost.run / cloudflare quick tunnel）
    '*.lhr.life',
    '*.trycloudflare.com',
  ],
  // 媒体代理会流式转发，关闭默认 body 限制相关的干扰
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
};

export default nextConfig;
