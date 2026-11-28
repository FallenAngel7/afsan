export const stampSubjects = [
  ['terrain', 'کوهستان و عوارض زمین'],
  ['water', 'آب‌ها، بندرها و کشتی‌ها'],
  ['flora', 'درختان و پوشش گیاهی'],
  ['settlements', 'شهرها، روستاها و دژها'],
  ['structures', 'پل‌ها، بناها و ویرانه‌ها'],
  ['magic', 'جادو، غارها و درگاه‌ها'],
  ['creatures', 'جانوران و موجودات افسانه‌ای'],
  ['characters', 'شخصیت‌ها و جنگجویان'],
  ['symbols', 'نشانه‌ها و تزیینات نقشه'],
] as const;

export type StampSubject = typeof stampSubjects[number][0];

const sheetSubjects = {
  mountain: 'terrain', hills: 'terrain', ridge: 'terrain', dune: 'terrain', snow: 'terrain',
  volcano: 'terrain', island: 'terrain', canyon: 'terrain', cliff: 'terrain', desert: 'terrain',
  river: 'water', wetland: 'water', waterfall: 'water', lake: 'water', ship: 'water',
  shore: 'water', waves: 'water',
  forest: 'flora', tree: 'flora', pine: 'flora', palm: 'flora', mushroom: 'flora',
  city: 'settlements', castle: 'settlements', tower: 'settlements', hut: 'settlements',
  village: 'settlements',
  stones: 'structures', bridge: 'structures', ruin: 'structures', gate: 'structures',
  statue: 'structures', pyramid: 'structures', monument: 'structures', machinery: 'structures',
  crystal: 'magic', portal: 'magic', cavern: 'magic',
  dragon: 'creatures', serpent: 'creatures', golem: 'creatures', spider: 'creatures',
  gryphon: 'creatures', octopus: 'creatures', phoenix: 'creatures', beast: 'creatures',
  warrior: 'characters', skeleton: 'characters',
  skull: 'symbols', banner: 'symbols',
} satisfies Record<string, StampSubject>;

type SheetStampId = `sheets-${keyof typeof sheetSubjects}-${number}`;

export function subjectForSheetStamp(id: SheetStampId): StampSubject {
  const motif = id.split('-')[1] as keyof typeof sheetSubjects;
  return sheetSubjects[motif];
}
