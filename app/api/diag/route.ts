import { NextResponse } from 'next/server';
import { findParser } from '@/lib/parsers';
import { ParseError } from '@/lib/errors';

export const runtime = 'nodejs';

/**
 * 诊断接口：把上游原始字段结构吐出来，用来查「图片没地址」这类问题。
 * 用法：/api/diag?url=<分享链接>
 * 只返回字段名和图片相关片段，不外泄完整原始响应。
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('url');
  if (!raw) {
    return NextResponse.json({ ok: false, message: '缺少 url 参数' }, { status: 400 });
  }

  try {
    const parser = findParser(new URL(raw.trim()));
    const ctx = await parser.resolve(raw.trim());
    const detail = await parser.fetchDetail(ctx);

    // 不同笔记的图片挂在 note.imageList / aweme_detail.images
    const note =
      (detail as Record<string, unknown>).note ??
      (detail as Record<string, unknown>).aweme_detail ??
      detail;
    const rec = (note as Record<string, unknown>) ?? {};
    const list = Array.isArray(rec.imageList) ? (rec.imageList as unknown[]) : [];
    const images = list.slice(0, 3).map((item) => {
      const r = (item as Record<string, unknown>) ?? {};
      const infoList = Array.isArray(r.infoList) ? (r.infoList as unknown[]) : [];
      return {
        keys: Object.keys(r),
        fileId: r.fileId ?? null,
        urlDefault: typeof r.urlDefault === 'string' ? 'present' : null,
        urlPre: typeof r.urlPre === 'string' ? 'present' : null,
        hasStream: Boolean(r.stream),
        hasLivePhoto: Boolean(r.livePhoto),
        hasVideo: Boolean(r.video),
        infoList: infoList.map((i) => {
          const ir = (i as Record<string, unknown>) ?? {};
          return { keys: Object.keys(ir), imageScene: ir.imageScene ?? null };
        }),
      };
    });

    return NextResponse.json({
      ok: true,
      platform: parser.platform,
      noteKeys: Object.keys(rec),
      imageCount: list.length,
      images,
    });
  } catch (error) {
    const code = error instanceof ParseError ? error.code : 'UPSTREAM_ERROR';
    return NextResponse.json(
      { ok: false, code, message: error instanceof Error ? error.message : '诊断失败' },
      { status: 500 }
    );
  }
}
