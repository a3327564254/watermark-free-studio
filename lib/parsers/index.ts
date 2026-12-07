import { douyinParser } from './douyin';
import { xhsParser } from './xhs';
import { ParseError } from '../errors';
import type { PlatformParser } from '../types';

const PARSERS: PlatformParser[] = [douyinParser, xhsParser];

export function findParser(url: URL): PlatformParser {
  const parser = PARSERS.find((p) => p.detect(url));
  if (!parser) {
    throw new ParseError('UNSUPPORTED', `暂不支持该平台（${url.hostname}）`);
  }
  return parser;
}

export function listPlatforms(): { platform: string; label: string; hosts: string[] }[] {
  return PARSERS.map((p) => ({
    platform: p.platform,
    label: p.label,
    hosts: p.hosts,
  }));
}

export { PARSERS };
