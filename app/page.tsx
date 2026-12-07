import { ParserApp } from '@/components/parse/ParserApp';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const DOUBAN = 'https://v.douyin.com/L4NpDJ6/';

export default function Home() {
  return (
    <div className="min-h-svh bg-canvas">
      <nav className="sticky top-0 z-50 border-b border-hair bg-nav backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-12 max-w-[1000px] items-center justify-between px-5">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-ink text-[10px] font-semibold text-canvas">
              W
            </span>
            <span className="text-[13px] font-semibold text-ink">无水印下载</span>
          </div>

          <div className="flex items-center gap-1">
            <span className="mr-1 h-1.5 w-1.5 rounded-full bg-[#30d158]" />
            <ThemeToggle />
          </div>
        </div>
      </nav>

      <main className="px-5 pb-20 pt-14 sm:pt-20">
        <div className="mx-auto max-w-[1000px]">
          <h1 className="text-center text-[36px] font-semibold leading-[1.12] tracking-[-0.035em] text-ink sm:text-[54px]">
            无水印下载
          </h1>

          <p className="mt-4 text-center text-[13.5px] leading-relaxed text-muted">
            抖音、小红书的公开作品，粘链接直接拿无水印流和原图
          </p>

          <div className="mx-auto mt-8 max-w-[880px] text-left">
            <ParserApp />
          </div>

          {/* 说明：左对齐的实句，不做卡片、不排比 */}
          <section className="mx-auto mt-16 max-w-[620px] border-t border-hair pt-8">
            <dl className="grid grid-cols-1 gap-y-5 text-[13px] leading-[1.7] sm:grid-cols-[88px_1fr] sm:gap-y-4">
              <dt className="font-mono text-[11.5px] tracking-[0.02em] text-muted-2">怎么用</dt>
              <dd className="text-ink">
                从抖音或小红书分享里复制链接，整段文案一起粘也行。
                点解析后直接存到相册；也可以复制 mp4 / jpg 直链，拿去剪辑软件或网盘。
              </dd>

              <dt className="font-mono text-[11.5px] tracking-[0.02em] text-muted-2">支持</dt>
              <dd className="text-ink">
                抖音、小红书（视频、图集、实况）。快手和 B 站还没做。
              </dd>

              <dt className="font-mono text-[11.5px] tracking-[0.02em] text-muted-2">注意</dt>
              <dd className="text-ink">
                直链带时效，一般几小时，别存着当永久地址用。
                只处理你自己能看到的公开内容。
              </dd>

              <dt className="font-mono text-[11.5px] tracking-[0.02em] text-muted-2">示例</dt>
              <dd>
                <a
                  href={`/?url=${encodeURIComponent(DOUBAN)}`}
                  className="text-brand underline decoration-brand/30 underline-offset-4 transition hover:decoration-brand"
                >
                  拿一条抖音视频试一下
                </a>
              </dd>
            </dl>
          </section>
        </div>
      </main>

      <footer className="border-t border-hair px-5 py-8">
        <div className="mx-auto max-w-[1000px]">
          <p className="text-[11.5px] text-muted-2">
            无水印下载 · 2026
          </p>
        </div>
      </footer>
    </div>
  );
}
