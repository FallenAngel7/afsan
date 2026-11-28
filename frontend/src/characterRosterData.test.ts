import { describe, expect, it } from 'vitest';
import {
  activeFacetCount, applyAttributeTemplate, emptyFacets, filterRoster, maxAttributes, traitsSet, type CharacterRosterRow,
} from './characterRosterData';

function row(patch: Partial<CharacterRosterRow>): CharacterRosterRow {
  return {
    id: 'id', name: 'نام', aliases: [], summary: null, status: 'Alive', tier: 'Supporting', isArchived: false,
    factions: [], appearanceCount: 0, completenessScore: 0, completenessTier: 'Sketch', completenessMissing: [], ...patch,
  };
}

const rows = [
  row({ id: 'a', name: 'آرش', tier: 'Main', avatarUrl: '/x', appearanceCount: 3, homePlaceId: 'p1',
    factions: [{ id: 'f1', name: 'نگهبانان', role: '' }] }),
  row({ id: 'b', name: 'بهار', status: 'Deceased', aliases: ['بانوی باد'] }),
  row({ id: 'c', name: 'کاوه', isArchived: true, tier: 'Minor' }),
];
const ids = (items: CharacterRosterRow[]) => items.map(item => item.id);

describe('filterRoster', () => {
  it('hides archived characters unless asked', () => {
    expect(ids(filterRoster(rows, emptyFacets, ''))).toEqual(['a', 'b']);
    expect(ids(filterRoster(rows, { ...emptyFacets, archived: true }, ''))).toEqual(['a', 'b', 'c']);
  });

  it('combines facets with AND and values within a facet with OR', () => {
    expect(ids(filterRoster(rows, { ...emptyFacets, tiers: ['Main', 'Minor'], archived: true }, ''))).toEqual(['a', 'c']);
    expect(ids(filterRoster(rows, { ...emptyFacets, tiers: ['Main'], statuses: ['Deceased'] }, ''))).toEqual([]);
    expect(ids(filterRoster(rows, { ...emptyFacets, factions: ['f1'] }, ''))).toEqual(['a']);
    expect(ids(filterRoster(rows, { ...emptyFacets, places: ['p1'] }, ''))).toEqual(['a']);
  });

  it('filters missing avatars, unused characters, and searches aliases', () => {
    expect(ids(filterRoster(rows, { ...emptyFacets, missingAvatar: true }, ''))).toEqual(['b']);
    expect(ids(filterRoster(rows, { ...emptyFacets, unused: true }, ''))).toEqual(['b']);
    expect(ids(filterRoster(rows, emptyFacets, 'باد'))).toEqual(['b']);
  });

  it('counts only narrowing facets', () => {
    expect(activeFacetCount({ ...emptyFacets, archived: true })).toBe(0);
    expect(activeFacetCount({ ...emptyFacets, tiers: ['Main', 'Minor'], unused: true })).toBe(3);
  });
});

describe('applyAttributeTemplate', () => {
  it('appends missing keys without overwriting existing values', () => {
    const result = applyAttributeTemplate([{ key: 'سن', value: '۳۲' }], ['سن', 'قد']);
    expect(result).toEqual([{ key: 'سن', value: '۳۲' }, { key: 'قد', value: '' }]);
  });

  it('respects the attribute cap', () => {
    const full = Array.from({ length: maxAttributes - 1 }, (_, index) => ({ key: 'k' + index, value: 'v' }));
    expect(applyAttributeTemplate(full, ['x', 'y', 'z'])).toHaveLength(maxAttributes);
  });
});

describe('traitsSet', () => {
  it('counts numeric axes only', () => {
    expect(traitsSet({ warmth: 0, pride: null, order: 80 })).toBe(2);
    expect(traitsSet(null)).toBe(0);
  });
});
