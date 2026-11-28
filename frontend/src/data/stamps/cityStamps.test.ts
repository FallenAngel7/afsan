import { snapCityStamp } from './cityWalls';
import { ground } from './citySvg';
import { sortStamps } from '../../geometry';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { expect, it, vi } from 'vitest';
import { stampUrl, stamps } from '../../stamps';
import { cityPalettes, loadCityStamp } from './cityPalettes';
import { cityVariantPool, cityVariantPools, cityTreeIds, cityHouseIds, cityStampCatalog, cityStamps, citySubjects, cityGroundArtIds, cityArtId, villageCollection, villageSubjects, villageCottageIds } from './cityStamps';
import { stampCollections } from '../../stamps';
import { isModularTile, tileFamily, variationGroup } from './cityTiles';

it('keeps the 684 world stamps alongside 49 visible city stamps in six subjects and 32 village stamps', () => {
  const city = cityStampCatalog.filter(stamp => stamp[0] === 'city');
  expect(stamps).toHaveLength(684);
  expect(city).toHaveLength(49);
  expect(cityStampCatalog.filter(stamp => stamp[0] === villageCollection)).toHaveLength(32);
  expect(new Set([...stamps, ...cityStampCatalog].map(([, id]) => id)).size).toBe(765);
  expect(citySubjects.map(([subject]) => cityStampCatalog.filter(stamp => stamp[3] === subject).length))
    .toEqual([7, 6, 13, 8, 8, 7]);
  expect(cityHouseIds).toHaveLength(6);
  expect(cityVariantPool('city-art-row-houses')).toBe(cityHouseIds);
  expect(cityVariantPool('city-art-windmill')).toBeUndefined();
  expect(cityTreeIds.map(id => id.slice(9))).toEqual(['oak-tree', 'oak-cluster', 'pine-tree', 'pine-cluster', 'flowering-bushes']);
  expect(cityVariantPool('city-art-pine-tree')).toBe(cityVariantPools[1]);
  expect([...cityStamps].filter(([, stamp]) => stamp.size === 192).map(([id]) => id))
    .toEqual(['city-plaza', 'city-grand-castle', 'city-library', 'city-art-grand-castle', 'city-art-grand-library', 'city-art-central-plaza']);
});

it('registers the 80 illustrated sprite-sheet stamps with a PNG on disk and its exact pixel size', async () => {
  const art = [...cityStamps].filter(([, stamp]) => stamp.art);
  expect(art).toHaveLength(80);
  const villageIds = new Set(cityStampCatalog.filter(stamp => stamp[0] === villageCollection).map(stamp => stamp[1]));
  for (const [id, {art: info}] of art) {
    const dir = villageIds.has(id) ? 'village' : 'city';
    expect(id).toBe(`city-art-${info!.file}`);
    expect(stampUrl(id, 'dark')).toBe(`/stamps/${dir}/${info!.file}.png`);
    const image = await loadImage(`public/stamps/${dir}/${info!.file}.png`);
    expect([image.width, image.height]).toEqual([info!.width, info!.height]);
    const canvas = createCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const {data} = context.getImageData(0, 0, image.width, image.height);
    expect(data[3]).toBe(0); // transparent corner: background removed
    expect(data.some((channel, index) => index % 4 === 3 && channel === 255)).toBe(true);
  }
});

it('registers the village & farm collection with fields underneath, fence snapping, a cottage pool and size variation only where wanted', () => {
  expect(stampCollections.some(([id, name]) => id === villageCollection && name.startsWith('روستا و مزرعه'))).toBe(true);
  const village = cityStampCatalog.filter(stamp => stamp[0] === villageCollection);
  expect(villageSubjects.every(([subject]) => village.some(stamp => stamp[3] === subject))).toBe(true);
  for (const file of ['wheat-field', 'vegetable-garden', 'pumpkin-patch']) expect(cityGroundArtIds.has(cityArtId(file))).toBe(true);
  const scarecrow = {assetId: cityArtId('scarecrow'), y: 100, scale: 1}, farmhouse = {assetId: cityArtId('timber-farmhouse'), y: 90, scale: 1};
  const field = {assetId: cityArtId('wheat-field'), y: 800, scale: 1};
  expect(sortStamps([scarecrow, farmhouse, field])[0]).toBe(field);
  for (const file of ['wood-fence-straight', 'wood-fence-corner', 'farm-gate', 'mossy-stone-wall']) {
    expect(cityStamps.get(cityArtId(file))?.snapAnchors).toHaveLength(2);
    expect(isModularTile(cityArtId(file))).toBe(true);
  }
  expect(tileFamily(cityArtId('farm-gate'))).toBe(tileFamily(cityArtId('wood-fence-straight')));
  expect(villageCottageIds.map(id => id.slice(9))).toEqual(['mud-cottage', 'timber-farmhouse', 'shepherd-cottage', 'herbalist-cottage']);
  expect(cityVariantPool(cityArtId('herbalist-cottage'))).toBe(villageCottageIds);
  expect(cityVariantPool(cityArtId('village-tavern'))).toBeUndefined();
  for (const file of ['haystacks', 'fruit-orchard']) expect(variationGroup(cityArtId(file))).toBe('organic');
  for (const file of ['mud-cottage', 'wooden-barn', 'wood-fence-straight', 'farm-gate', 'mossy-stone-wall', 'wheat-field', 'scarecrow'])
    expect(variationGroup(cityArtId(file))).toBe('built');
});

it('keeps illustrated roads and the plaza below every building, trees and carts', () => {
  const ids = ['road-cobble-straight', 'road-cobble-curve', 'road-cobble-cross', 'alley-dirt', 'central-plaza'];
  const things = ['noble-manor', 'oak-tree', 'horse-cart'].map((name, i) => ({assetId: `city-art-${name}`, y: 50 + i, scale: 1}));
  for (const id of ids) {
    const ground = {assetId: `city-art-${id}`, y: 900, scale: 1};
    expect(sortStamps([...things, ground])[0]).toBe(ground);
  }
});

it('sorts illustrated buildings by ground y and keeps the illustrated plaza underneath', () => {
  const castle = {assetId: 'city-art-grand-castle', y: 300, scale: 1};
  const tavern = {assetId: 'city-art-tavern-inn', y: 400, scale: 1};
  const plaza = {assetId: 'city-art-central-plaza', y: 500, scale: 1};
  expect(sortStamps([plaza, tavern, castle])).toEqual([plaza, castle, tavern]);
});

it('resolves and rasterizes every city stamp in all four map styles', async () => {
  for (const [id, {size, art}] of cityStamps) {
    if (art) continue;
    for (const [style, palette] of Object.entries(cityPalettes)) {
      const url = stampUrl(id, style);
      const svg = decodeURIComponent(url.split(',')[1]);
      expect(svg).toContain(`viewBox="0 0 ${size} ${size}"`);
      expect(svg).toContain(`fill="${palette.SHADOW}" opacity="0.32"`);
      expect(svg).toContain(`stroke="${palette.INK}" stroke-width="2.2"`);
      expect(svg).not.toMatch(/\{\{|<(polygon|rect|circle|ellipse)\b/);
      expect(svg).toContain('stroke-width="1" stroke-opacity="0.8"');
      expect(svg).toContain('<linearGradient');
      const image = await loadImage(new TextEncoder().encode(svg));
      const canvas = createCanvas(size, size);
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, size, size);
      const {data} = context.getImageData(0, 0, size, size);
      expect(data.some((channel, index) => index % 4 === 3 && channel === 255)).toBe(true);
    }
    expect(stampUrl(id)).toBe(stampUrl(id, 'classic'));
  }
});

it('shares an image across placements and keeps separate cached images per style', async () => {
  const decode = vi.fn(async () => {});
  vi.stubGlobal('Image', class { decode = decode; });
  try {
    const classic = loadCityStamp('city-cottage', 'classic')!;
    const dark = loadCityStamp('city-cottage', 'dark')!;
    await Promise.all([classic.ready, dark.ready]);
    expect(loadCityStamp('city-cottage', 'classic')?.image).toBe(classic.image);
    expect(loadCityStamp('city-cottage', 'dark')?.image).toBe(dark.image);
    expect(dark.image).not.toBe(classic.image);
    expect(decode).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});


it('joins wall endpoints at each isometric heading, including mixed scales and a corner', () => {
 for(const rotation of [0,90,180,270]){
   const wall={id:'a',assetId:'city-wall-straight',x:200,y:200,rotation,scale:1.5};
   const [ax,ay]=ground(44,0,rotation);
   const [bx,by]=ground(-32,-16,rotation);
   const x=wall.x+ax*wall.scale-bx,y=wall.y+ay*wall.scale-by;
   const corner=snapCityStamp({...wall,id:'b',assetId:'city-wall-corner',scale:1,x:x+2,y:y-2,rotation:rotation+15},[wall]);
   expect(corner.x).toBeCloseTo(x);
   expect(corner.y).toBeCloseTo(y);
   expect(corner.rotation).toBe(rotation);
 }
});

it('draws the larger background building behind a smaller foreground building',()=>{
 const front={assetId:'city-cottage',y:101,scale:.5}, back={assetId:'city-grand-castle',y:100,scale:2};
 expect(sortStamps([front,back])).toEqual([back,front]);
});

it('joins both road surfaces at the same ground socket and draws the road under buildings',()=>{
 const road={id:'a',assetId:'city-cobblestone',x:120,y:120,rotation:0,scale:1};
 const [dx,dy]=ground(80,0,0);
 const alley=snapCityStamp({...road,id:'b',assetId:'city-dirt-alley',x:120+dx-2,y:120+dy+2,rotation:-15},[road]);
 expect(alley).toMatchObject({rotation:0});
 expect(alley.x).toBeCloseTo(120+dx);
 expect(alley.y).toBeCloseTo(120+dy);
 const home={id:'home',assetId:'city-cottage',x:120,y:100,rotation:0,scale:1};
 expect(sortStamps([home,alley])).toEqual([alley,home]);
});

it('joins straight walls directly to gatehouse and watchtower sockets',()=>{
 for(const [assetId,radius] of [['city-gate',42],['city-watchtower',15]] as const){
   const landmark={id:'landmark',assetId,x:150,y:150,rotation:90,scale:1};
   const [dx,dy]=ground(radius+44,0,90);
   const segment=snapCityStamp({...landmark,id:'wall',assetId:'city-wall-straight',x:150+dx+3,y:150+dy+2},[landmark]);
   expect(segment.x).toBeCloseTo(150+dx);
   expect(segment.y).toBeCloseTo(150+dy);
 }
});
