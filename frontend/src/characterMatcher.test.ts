import { describe, expect, it } from 'vitest';
import { buildMatcher, findMatches, normalizeSearch } from './characterMatcher';

const cast = buildMatcher([
  { id: 'varka', name: 'وارکا', aliases: ['وارکای پیر'] },
  { id: 'arash', name: 'آرش', aliases: [] },
  { id: 'ashira', name: 'آشیرا', aliases: ['آشیرا بانو'] },
  { id: 'kian', name: 'کیان' },
  { id: 'x', name: 'ک' },
]);

function names(text: string) {
  return findMatches(text, cast).map(match => [text.slice(match.from, match.to), match.characterId]);
}

describe('character matcher', () => {
  it('folds Arabic ي/ك into Persian ی/ک', () => {
    expect(names('سپس كيان آمد.')).toEqual([['كيان', 'kian']]);
  });

  it('treats ZWNJ as a word boundary so plural suffixes still match', () => {
    expect(names('وارکا‌ها رسیدند')).toEqual([['وارکا', 'varka']]);
  });

  it('never matches inside a longer word', () => {
    expect(names('آرشیو کهنه را آرش گشود')).toEqual([['آرش', 'arash']]);
  });

  it('prefers the longest alias at the same position', () => {
    expect(names('آشیرا بانو و آشیرا')).toEqual([['آشیرا بانو', 'ashira'], ['آشیرا', 'ashira']]);
    expect(names('وارکای پیر خندید')).toEqual([['وارکای پیر', 'varka']]);
  });

  it('ignores diacritics and tatweel and keeps original offsets', () => {
    const text = '«آرَش» و وارکــا';
    expect(names(text)).toEqual([['آرَش', 'arash'], ['وارکــا', 'varka']]);
  });

  it('skips one-letter names', () => {
    expect(names('ک رفت')).toEqual([]);
  });

  it('keeps search normalization joining ZWNJ words', () => {
    expect(normalizeSearch('كَيان‌ها')).toBe('کیانها');
  });
});
