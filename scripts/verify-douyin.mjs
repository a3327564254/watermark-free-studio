#!/usr/bin/env node
/**
 * 抖音无水印解析 —— 最小可跑验证脚本
 * 依赖：仅 Node 18+ 原生 fetch，无第三方包
 * 用法：
 *   node verify-douyin.mjs "7.94 复制打开抖音，看看【xxx】的作品 https://v.douyin.com/xxxxx/"
 *   node verify-douyin.mjs 7234567890123456789
 */

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; 2210132C Build/TKQ1.220829.002) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36';
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const DETAIL_ENDPOINT = 'https://api.amemv.com/aweme/v1/aweme/detail/';
const ORIGINAL_PLAY = 'https://aweme.snssdk.com/aweme/v1/play/';

/** 1. 从分享文案里抠出第一个链接 */
function extractShareUrl(text) {
  const m = text.match(/https?:\/\/[^\s"'<>]+/i);
  return m ? m[0].replace(/['"，。；,.;]+$/, '') : null;
}

/** 2. 从任意抖音链接里抠出 aweme_id */
function extractAwemeId(url) {
  const patterns = [
    /\/video\/(\d{15,20})/,
    /\/note\/(\d{15,20})/,
    /[?&]modal_id=(\d{15,20})/,
    /[?&]aweme_id=(\d{15,20})/,
    /\/(\d{15,20})(?:\?|$|\/)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

/** 3. 跟随 302（只跟 Location，不下载 body） */
async function followRedirect(url, max = 4) {
  let current = url;
  for (let i = 0; i < max; i++) {
    const res = await fetch(current, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': DESKTOP_UA },
    });
    if (res.status < 300 || res.status >= 400) return current;
    const loc = res.headers.get('location');
    if (!loc) return current;
    current = loc.startsWith('http')
      ? loc
      : new URL(loc, current).toString();
  }
  return current;
}

/** 4. 免 Cookie、免签名的详情接口 */
async function fetchDetail(awemeId) {
  const qs = new URLSearchParams({
    aweme_id: awemeId,
    aid: '6383',
    device_platform: 'web',
    version_code: '190500',
    version_name: '19.5.0',
  });
  const res = await fetch(`${DETAIL_ENDPOINT}?${qs}`, {
    headers: {
      'User-Agent': MOBILE_UA,
      Accept: 'application/json, text/plain, */*',
    },
  });
  const json = await res.json();
  if (json.status_code !== 0) {
    throw new Error(
      `status_code=${json.status_code} filter=${JSON.stringify(json.filter_detail ?? null)}`
    );
  }
  if (!json.aweme_detail) {
    throw new Error(
      `aweme_detail 为空（作品可能已删/私密/地区限制）: ${JSON.stringify(
        json.filter_detail ?? null
      )}`
    );
  }
  return json.aweme_detail;
}

/** 5. 原画：vid 走 302 拿真实 mp4（比 play_addr 更高清） */
async function resolveOriginal(vid, ratio = '1080p') {
  if (!vid) return null;
  const seed = `${ORIGINAL_PLAY}?video_id=${encodeURIComponent(vid)}&ratio=${ratio}&line=0`;
  try {
    return await followRedirect(seed, 3);
  } catch {
    return seed;
  }
}

/** 6. 归一化出所有媒体地址 */
async function normalize(detail) {
  const awemeId = detail.aweme_id;
  const video = detail.video ?? {};
  const vid = video.play_addr?.uri ?? video.playAddr?.[0]?.uri ?? video.uri ?? null;

  // playwm -> play 是老网站的写法；新接口 play_addr 本身就是无水印流
  const unwatermarked = (video.play_addr?.url_list ?? []).map((u) =>
    u.replace('/playwm/', '/play/')
  );

  // 多档码率：挑 bit_rate 最大的那档
  const gears = (video.bit_rate ?? [])
    .map((g) => ({
      bitrate: g.bit_rate,
      url: g.play_addr?.url_list?.[0],
      w: g.play_addr?.width,
      h: g.play_addr?.height,
    }))
    .filter((g) => g.url)
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

  const images = (detail.images ?? []).map((img) => ({
    url: img.url_list?.[0] ?? null,
    live: img.video?.play_addr?.url_list?.[0] ?? null,
  }));

  const original = await resolveOriginal(vid);

  return {
    aweme_id: String(awemeId),
    type: images.length ? 'image' : 'video',
    title: (detail.desc ?? '').split('\n')[0].trim(),
    desc: detail.desc ?? '',
    author: {
      nickname: detail.author?.nickname ?? '',
      sec_uid: detail.author?.sec_uid ?? '',
      uid: detail.author?.uid ?? '',
      avatar: detail.author?.avatar_thumb?.url_list?.[0] ?? '',
    },
    cover: video.origin_cover?.url_list?.[0] ?? video.cover?.url_list?.[0] ?? null,
    music: {
      title: detail.music?.title ?? '',
      url: detail.music?.play_url?.url_list?.[0] ?? null,
    },
    video: {
      vid,
      original,                                   // 原画 302 直链
      main: unwatermarked[0] ?? null,             // 主无水印流
      backups: unwatermarked.slice(1),            // 备用 CDN
      gears,                                      // 多档码率
    },
    images,
    statistics: {
      digg: detail.statistics?.digg_count ?? 0,
      comment: detail.statistics?.comment_count ?? 0,
      share: detail.statistics?.share_count ?? 0,
      collect: detail.statistics?.collect_count ?? 0,
    },
  };
}

/** 主流程 */
async function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('用法: node verify-douyin.mjs "<分享文案或链接或 aweme_id>"');
    process.exit(1);
  }

  // 纯 ID 直接进详情接口
  if (/^\d{15,20}$/.test(input.trim())) {
    console.log('[1] 识别为裸 aweme_id，跳过短链解析');
    return dump(await normalize(await fetchDetail(input.trim())));
  }

  let url = extractShareUrl(input) ?? input;
  let awemeId = extractAwemeId(url);

  if (!awemeId) {
    console.log('[1] 识别为短链/无 ID，跟随重定向…');
    const real = await followRedirect(url);
    console.log('    →', real);
    awemeId = extractAwemeId(real) ?? (/^\d{15,20}$/.test(input) ? input : null);
  }
  if (!awemeId) throw new Error('无法提取 aweme_id');
  console.log('[2] aweme_id =', awemeId);

  console.log('[3] 请求详情接口…');
  const detail = await fetchDetail(awemeId);

  console.log('[4] 归一化媒体地址…');
  const result = await normalize(detail);
  dump(result);
}

/** 统一输出 */
function dump(result) {
  console.log('\n===== 解析结果 =====');
  console.log(JSON.stringify(result, null, 2));
  console.log('\n===== 下载提示 =====');
  console.log('播放/下载必须带 Referer: https://www.douyin.com/ ，否则 douyinvod.com 返回 403');
}

main().catch((e) => {
  console.error('[FAIL]', e.message);
  process.exitCode = 1;   // 不用 process.exit，避免 Windows 上 libuv 关闭断言
});
