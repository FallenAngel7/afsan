// Persian-safe plain-text name recognition. Pure logic (no DOM) so it can be unit-tested and
// reused by the editor highlighter without ever modifying the author's text.

/** Search-style normalization: folds ي/ى/ك, drops tatweel, ZWNJ/ZWJ and diacritics, collapses spaces. */
export function normalizeSearch(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('fa')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[ـ‌‍\p{M}]+/gu, '').replace(/\s+/g, ' ').trim();
}

export type MatchableCharacter = { id: string; name: string; aliases?: string[] | null };
export type CharacterMatch = { from: number; to: number; characterId: string };
export type CharacterMatcher = { byFirst: Map<string, { term: string; id: string }[]>; size: number };

const skipped = /[ـ\p{M}]/u;
const wordChar = /[\p{L}\p{N}]/u;

function foldChar(ch: string) {
  return ch === 'ي' || ch === 'ى' ? 'ی' : ch === 'ك' ? 'ک' : ch;
}

/**
 * Normalizes text for matching while remembering where each normalized character came from.
 * Every non letter/digit run (spaces, punctuation, ZWNJ/ZWJ) becomes one boundary space, so
 * «وارکا‌ها» reads as «وارکا ها» but «آرشیو» stays one word.
 */
export function normalizeWithMap(text: string) {
  let out = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const raw of text) {
    const start = index;
    index += raw.length;
    for (const piece of raw.normalize('NFKC').toLocaleLowerCase('fa')) {
      if (skipped.test(piece)) continue;
      const ch = foldChar(piece);
      if (!wordChar.test(ch)) {
        if (out.length && out[out.length - 1] !== ' ') { out += ' '; starts.push(start); ends.push(index); }
        continue;
      }
      out += ch;
      starts.push(start);
      ends.push(index);
    }
  }
  return { text: out, starts, ends };
}

function normalizeTerm(value: string) {
  return normalizeWithMap(value).text.trim();
}

export function buildMatcher(characters: MatchableCharacter[]): CharacterMatcher {
  const byFirst = new Map<string, { term: string; id: string }[]>();
  const seen = new Set<string>();
  let size = 0;
  for (const character of characters) {
    for (const name of [character.name, ...(character.aliases ?? [])]) {
      const term = normalizeTerm(name ?? '');
      if ([...term].filter(ch => wordChar.test(ch)).length < 2) continue;
      if (seen.has(term)) continue; // first character to claim a name keeps it
      seen.add(term);
      const first = term[0];
      const bucket = byFirst.get(first) ?? [];
      bucket.push({ term, id: character.id });
      byFirst.set(first, bucket);
      size++;
    }
  }
  for (const bucket of byFirst.values()) bucket.sort((a, b) => b.term.length - a.term.length);
  return { byFirst, size };
}

/** Non-overlapping, whole-word matches; at each position the longest name or alias wins. */
export function findMatches(text: string, matcher: CharacterMatcher): CharacterMatch[] {
  if (!matcher.size || !text) return [];
  const { text: norm, starts, ends } = normalizeWithMap(text);
  const matches: CharacterMatch[] = [];
  let i = 0;
  while (i < norm.length) {
    if (norm[i] === ' ' || (i > 0 && norm[i - 1] !== ' ')) { i++; continue; }
    const hit = matcher.byFirst.get(norm[i])?.find(({ term }) => norm.startsWith(term, i)
      && (i + term.length === norm.length || norm[i + term.length] === ' '));
    if (!hit) { i++; continue; }
    matches.push({ from: starts[i], to: ends[i + hit.term.length - 1], characterId: hit.id });
    i += hit.term.length;
  }
  return matches;
}
