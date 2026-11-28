import { CityScene } from './citySvg';
import artSizes from './cityArtManifest.json';
export const cityCollection = 'city';
export const cityHouseSubject = 'city-houses';
export const citySubjects = [
  ['city-plazas', 'میادین و تقاطع‌ها'],
  ['city-fortifications', 'دژها و دیوارهای شهر'],
  ['city-landmarks', 'بناهای مهم و عمومی'],
  [cityHouseSubject, 'خانه‌ها و محله‌ها'],
  ['city-foliage', 'طبیعت و تزیینات'],
  ['city-props', 'جزئیات شهری'],
] as const;

const catalog = [
['city-plaza', 'میدان مرکزی شهر', 'city-plazas', 192],
['city-fountain-square', 'میدان فواره', 'city-plazas', 128],
['city-market-square', 'میدان بازار', 'city-plazas', 128],
['city-crossroads', 'چهارراه سنگی', 'city-plazas', 128],
['city-grand-castle', 'قلعه بزرگ', 'city-fortifications', 192],
['city-small-castle', 'قلعه کوچک', 'city-fortifications', 128],
['city-gate', 'دروازه شهر', 'city-fortifications', 128],
['city-watchtower', 'برج دیده‌بانی', 'city-fortifications', 128],
['city-wall-straight', 'دیوار شهر (مستقیم)', 'city-fortifications', 128],
['city-wall-corner', 'دیوار شهر (گوشه)', 'city-fortifications', 128],
['city-library', 'کتابخانه بزرگ', 'city-landmarks', 192],
['city-academy', 'برج جادو / آکادمی', 'city-landmarks', 128],
['city-temple', 'معبد', 'city-landmarks', 128],
['city-inn', 'مهمانخانه / میکده', 'city-landmarks', 128],
['city-guildhall', 'تالار اصناف', 'city-landmarks', 128],
['city-cottage', 'خانه کوچک ساده', cityHouseSubject, 128],
['city-townhouse', 'خانه ال‌شکل', cityHouseSubject, 128],
['city-courtyard-house', 'خانه حیاط‌دار', cityHouseSubject, 128],
['city-rowhouses', 'ردیف خانه‌های شهری', cityHouseSubject, 128],
['city-manor', 'عمارت اشرافی', cityHouseSubject, 128],
['city-hut', 'کلبه چوبی', cityHouseSubject, 128],
['city-warehouse', 'انبار / کارگاه', cityHouseSubject, 128],
['city-covered-market', 'بازارچه سرپوشیده', cityHouseSubject, 128],
['city-stone-bridge', 'پل سنگی', 'city-props', 128],
['city-well', 'چاه آب', 'city-props', 128],
['city-park', 'باغچه و درخت شهری', 'city-foliage', 128],
['city-dock', 'اسکله چوبی', 'city-props', 128],
['city-oak', 'درخت بزرگ شهری', 'city-foliage', 128],
['city-conifer', 'درخت مخروطی', 'city-foliage', 128],
['city-shrub', 'درختچه و پوشش گیاهی', 'city-foliage', 128],
['city-cobblestone', 'مسیر سنگ‌فرش', 'city-plazas', 128],
['city-dirt-alley', 'جاده خاکی درون‌شهری', 'city-plazas', 128],
] as const;

// Illustrated bitmap stamps sliced from the fantasy city sprite sheet by scripts/slice-city-sheet.py.
// `size` is the world-space length of the stamp's longest side at scale 1.
const artCatalog = [
['grand-castle', 'قلعه بزرگ', 'city-fortifications', 192],
['mini-castle', 'قلعه کوچک', 'city-fortifications', 128],
['city-gatehouse', 'دروازه‌خانه شهر', 'city-fortifications', 128],
['watchtower', 'برج دیده‌بانی', 'city-fortifications', 128],
['wall-straight', 'دیوار شهر مستقیم', 'city-fortifications', 128],
['wall-corner', 'دیوار شهر گوشه', 'city-fortifications', 128],
['grand-library', 'کتابخانه بزرگ', 'city-landmarks', 192],
['wizard-tower', 'برج جادوگر', 'city-landmarks', 128],
['temple', 'معبد', 'city-landmarks', 128],
['tavern-inn', 'مهمانخانه و میکده', 'city-landmarks', 128],
['guildhall', 'تالار اصناف', 'city-landmarks', 128],
['central-plaza', 'میدان مرکزی', 'city-plazas', 192],
['market-square', 'میدان بازار', 'city-plazas', 160],
['stone-bridge', 'پل سنگی', 'city-props', 160],
['town-well', 'چاه آب شهر', 'city-props', 96],
['river-dock', 'اسکله رودخانه', 'city-props', 128],
// Sheet 2
['cottage-thatched', 'کلبه کاهگلی', cityHouseSubject, 128],
['townhouse-stone', 'خانه سنگی باریک', cityHouseSubject, 128],
['house-l-shaped', 'خانه ال‌شکل', cityHouseSubject, 128],
['house-courtyard', 'خانه حیاط‌دار', cityHouseSubject, 128],
['row-houses', 'ردیف خانه‌های شهری', cityHouseSubject, 144],
['noble-manor', 'عمارت اشرافی', cityHouseSubject, 144],
['rustic-hut', 'کلبه چوبی', cityHouseSubject, 128],
['stone-warehouse', 'انبار سنگی', cityHouseSubject, 128],
['blacksmith-forge', 'آهنگری', 'city-landmarks', 128],
['bakery-oven', 'نانوایی', 'city-landmarks', 128],
['windmill', 'آسیاب بادی', 'city-landmarks', 128],
['watermill', 'آسیاب آبی', 'city-landmarks', 128],
['barn-stables', 'اصطبل و انبار', 'city-landmarks', 144],
['market-arcade', 'بازارچه سرپوشیده', 'city-landmarks', 128],
['small-chapel', 'نیایشگاه محله', 'city-landmarks', 128],
['ruined-house', 'خانه ویران‌شده', 'city-landmarks', 128],
// Sheet 3
['oak-tree', 'درخت بلوط', 'city-foliage', 112],
['oak-cluster', 'گروه درختان بلوط', 'city-foliage', 128],
['pine-tree', 'درخت کاج', 'city-foliage', 112],
['pine-cluster', 'گروه درختان کاج', 'city-foliage', 128],
['city-park', 'باغچه و پارک شهری', 'city-foliage', 144],
['flowering-bushes', 'بوته و گلزار', 'city-foliage', 96],
['hedge-straight', 'پرچین مستقیم', 'city-foliage', 96],
['hedge-corner', 'پرچین گوشه', 'city-foliage', 80],
['road-cobble-straight', 'جاده سنگ‌فرش مستقیم', 'city-plazas', 144],
['road-cobble-curve', 'جاده سنگ‌فرش خمیده', 'city-plazas', 112],
['road-cobble-cross', 'چهارراه سنگ‌فرش', 'city-plazas', 144],
['alley-dirt', 'کوچه خاکی', 'city-plazas', 144],
['horse-cart', 'گاری چوبی', 'city-props', 80],
['barrels-crates', 'بشکه و صندوق‌ها', 'city-props', 56],
['stone-statue', 'تندیس سنگی', 'city-props', 80],
['street-lantern', 'چراغ و تابلوی راهنما', 'city-props', 88],
] as const;

// روستا و مزرعه: the village & farm collection, sliced from two more sprite sheets into public/stamps/village/.
// These share the city machinery (ids are `city-art-<file>`, so y-sorting, snapping and size handling apply unchanged).
export const villageCollection = 'village';
export const villageSubjects = [
  ['village-buildings', 'خانه‌ها و بناهای روستایی'],
  ['village-fields', 'مزارع و باغ‌ها'],
  ['village-fences', 'حصارها و دیوارها'],
  ['village-details', 'جزئیات روستایی'],
] as const;
const villageArtCatalog = [
// Sheet 1: خانه‌ها و بناهای روستایی
['mud-cottage', 'کلبه کاهگلی', 'village-buildings', 128],
['timber-farmhouse', 'خانه مزرعه چوبی', 'village-buildings', 128],
['shepherd-cottage', 'کلبه چوپان', 'village-buildings', 128],
['fisherman-hut', 'کلبه ماهیگیر', 'village-buildings', 112],
['village-tavern', 'میکده روستایی', 'village-buildings', 128],
['elder-hall', 'خانه کدخدا', 'village-buildings', 144],
['stone-millhouse', 'آسیاب سنگی', 'village-buildings', 128],
['wooden-granary', 'انبار غله', 'village-buildings', 104],
['wooden-barn', 'طویله و انبار کاه', 'village-buildings', 144],
['chicken-coop', 'مرغدانی', 'village-buildings', 112],
['pigsty-pen', 'آغل دام', 'village-buildings', 120],
['hay-shed', 'سایه‌بان علوفه', 'village-buildings', 112],
['village-smithy', 'آهنگری روستا', 'village-buildings', 128],
['herbalist-cottage', 'کلبه عطار', 'village-buildings', 128],
['wooden-chapel', 'نیایشگاه چوبی', 'village-buildings', 128],
['wooden-footbridge', 'پل چوبی', 'village-details', 112],
// Sheet 2: مزارع، پرچین‌ها و جزئیات روستایی
['wheat-field', 'مزرعه گندم', 'village-fields', 144],
['vegetable-garden', 'باغچه سبزیجات', 'village-fields', 144],
['pumpkin-patch', 'مزرعه کدو', 'village-fields', 144],
['fruit-orchard', 'باغ میوه', 'village-fields', 128],
['wood-fence-straight', 'حصار چوبی مستقیم', 'village-fences', 96],
['wood-fence-corner', 'حصار چوبی گوشه', 'village-fences', 88],
['farm-gate', 'دروازه مزرعه', 'village-fences', 96],
['mossy-stone-wall', 'دیوار سنگی کوتاه', 'village-fences', 96],
['scarecrow', 'مترسک', 'village-details', 80],
['haystacks', 'کپه کاه', 'village-details', 88],
['firewood-pile', 'هیزم و تبر', 'village-details', 72],
['village-well', 'چاه روستایی', 'village-details', 88],
['campfire-pot', 'آتش و دیگ', 'village-details', 72],
['clothesline', 'بند رخت', 'village-details', 96],
['wooden-rowboat', 'قایق چوبی', 'village-details', 96],
['roadside-shrine', 'تندیس کنار جاده', 'village-details', 80],
] as const;
const villageFiles: ReadonlySet<string> = new Set(villageArtCatalog.map(([file]) => file));
const artManifest: Record<string, { width: number; height: number }> = artSizes;
export const cityArtId = (file: string) => `city-art-${file}`;
export const cityArtUrl = (file: string) => `${import.meta.env.BASE_URL}stamps/${villageFiles.has(file) ? 'village' : 'city'}/${file}.png`;
// Flat ground pieces: drawn beneath every building, whatever their y. Fields sit under scarecrows, fences and farmhouses.
export const cityGroundArtIds: ReadonlySet<string> = new Set(
  ['central-plaza', 'road-cobble-straight', 'road-cobble-curve', 'road-cobble-cross', 'alley-dirt',
    'wheat-field', 'vegetable-garden', 'pumpkin-patch'].map(cityArtId));

// Procedural stamps superseded by the illustrated set: hidden from the library, but still drawable
// so saved maps that already contain them keep rendering.
const supersededIds=new Set(['city-plaza','city-market-square','city-grand-castle','city-small-castle','city-gate','city-watchtower',
  'city-wall-straight','city-wall-corner','city-library','city-academy','city-temple','city-inn','city-guildhall',
  'city-stone-bridge','city-well','city-dock',
  'city-park','city-oak','city-conifer','city-shrub','city-cobblestone','city-dirt-alley','city-crossroads',
  'city-cottage','city-townhouse','city-courtyard-house','city-rowhouses','city-manor','city-hut','city-warehouse','city-covered-market']);
export const cityStampCatalog=[
  ...catalog.filter(([id])=>!supersededIds.has(id)).map(([id,name,subject])=>[cityCollection,id,name,subject] as const),
  ...artCatalog.map(([file,name,subject])=>[cityCollection,cityArtId(file),name,subject] as const),
  ...villageArtCatalog.map(([file,name,subject])=>[villageCollection,cityArtId(file),name,subject] as const),
];
export type SnapAnchor={x:number;y:number};
type CityStampInfo={size:number;art?:{file:string;width:number;height:number};
  /** Open ends where a modular neighbour joins, as fractions (0..1) of the image width/height. */
  snapAnchors?:readonly SnapAnchor[]};
// Modular 2.5D pieces: the two drawn ends of each diagonal, and the two open ends of each L.
const artSnapAnchors:Record<string,readonly SnapAnchor[]>={
  'wall-straight':[{x:.07,y:.6},{x:.9,y:.1}],
  'wall-corner':[{x:.05,y:.31},{x:.91,y:.11}],
  'hedge-straight':[{x:.05,y:.1},{x:.785,y:.54}],
  'hedge-corner':[{x:.79,y:.07},{x:.81,y:.72}],
  'road-cobble-straight':[{x:.19,y:.81},{x:.82,y:.19}],
  'alley-dirt':[{x:.18,y:.83},{x:.83,y:.15}],
  'road-cobble-curve':[{x:.74,y:.12},{x:.6,y:.86}],
  'road-cobble-cross':[{x:.05,y:.26},{x:.94,y:.26},{x:.05,y:.73},{x:.94,y:.74}],
  // Farm fences and the low stone wall: the posts / courses at each open end, measured from the sliced PNGs.
  'wood-fence-straight':[{x:.051,y:.224},{x:.941,y:.781}],
  'wood-fence-corner':[{x:.047,y:.678},{x:.946,y:.703}],
  'farm-gate':[{x:.047,y:.442},{x:.95,y:.729}],
  // Inset from the rounded end stones so neighbouring wall pieces overlap instead of leaving a gap.
  'mossy-stone-wall':[{x:.09,y:.8},{x:.91,y:.37}],
};
export const cityStamps=new Map<string,CityStampInfo>([
  ...catalog.map(([id,,,size])=>[id,{size}] as [string,CityStampInfo]),
  ...[...artCatalog,...villageArtCatalog].map(([file,,,size])=>[cityArtId(file),{size,art:{file,...artManifest[file]},
    ...(artSnapAnchors[file]?{snapAnchors:artSnapAnchors[file]}:{})}] as [string,CityStampInfo]),
]);
// تنوع خودکار: placing any stamp of a pool swaps in a random sibling from the same pool.
export const cityHouseIds:readonly string[]=['cottage-thatched','townhouse-stone','house-l-shaped','house-courtyard','row-houses','rustic-hut'].map(cityArtId);
export const cityTreeIds:readonly string[]=['oak-tree','oak-cluster','pine-tree','pine-cluster','flowering-bushes'].map(cityArtId);
export const villageCottageIds:readonly string[]=['mud-cottage','timber-farmhouse','shepherd-cottage','herbalist-cottage'].map(cityArtId);
export const cityVariantPools:readonly (readonly string[])[]=[cityHouseIds,cityTreeIds,villageCottageIds];
export const cityVariantPool=(id:string)=>cityVariantPools.find(pool=>pool.includes(id));

export function drawCityStamp(id:string, yaw=0){
 const s=new CityScene(cityStamps.get(id)!.size,yaw);
 const fountain=(r:number)=>{
   s.tower(0,0,r,3,'bowl');s.tower(0,0,r*.22,7,'bowl',3);
   s.tower(0,0,r*.56,3,'bowl',10);s.tower(0,0,r*.14,7,'spire',13);
 };
 const cottage=(x:number,z:number,w:number,d:number,h:number)=>{
   s.house(x,z,w,d,h,d*.5);s.box(x+w*.23,z+d*.46,4,5,11,'stone',h+d*.4);
 };
 const stall=(x:number,z:number)=>{
   s.box(x,z,15,10,5,'timber');s.tent(x-1,z-1,17,12,x<0?'{{ACCENT}}':'{{ROOF_PRIMARY}}');
   s.box(x+1,z+11,13,3,4,'plain');for(let i=0;i<3;i++)s.tower(x+3+i*4,z+12,1.5,1,'bowl',4);
 };
 const steps=(width:number,z:number)=>{
   for(let i=0;i<5;i++)s.box(-width/2,z+i*2.4,width,2.5,7-i*1.3,'plain');
 };
 switch(id){
 case 'city-grand-castle':case 'city-small-castle':{
   const grand=id==='city-grand-castle',r=grand?40:25,span=2*r;
   s.box(-r-3,-r-3,span+6,span+6,5);
   s.wall(-r,-r,span,5,grand?27:17);s.wall(-r,-r,5,span,21);
   s.wall(r-5,-r,5,span,19);s.wall(-r,r-5,r-9,5,17);s.wall(9,r-5,r-9,5,17);
   s.arch(-10,r-7,20,7,23,true);
   cottage(-r+6,-r+8,grand?18:9,grand?15:8,grand?15:9);
   s.box(-r*.52,-r*.63,r,r*.9,grand?39:24);
   s.house(-r*.52,-r*.63,r,r*.9,grand?37:22,grand?16:11,true);
   for(const x of [-r,r])for(const z of [-r,r]){
     const h=grand?(z<0?62:35):(z<0?33:21);
     s.tower(x,z,grand?9:6,h,z<0&&!grand?'spire':'battlement');if(grand)s.ornament(x,z,h+2);
   }
   steps(grand?18:12,r-14);break;
 }
 case 'city-wall-straight':s.wall(-44,-3,88,6,18);break;
 case 'city-wall-corner':s.wall(-32,-19,64,6,18);s.wall(26,-16,6,44,18);break;
 case 'city-gate':
   s.wall(-42,-3,20,6,18);s.wall(22,-3,20,6,18);
   s.arch(-22,-6,44,12,27,true);
   for(const x of [-23,23])s.tower(x,0,9,39,'spire');
   break;
 case 'city-watchtower':s.tower(0,0,17,7,'bowl');s.tower(0,0,12,39,'battlement',7);s.tower(0,0,10,8,'spire',46);break;
 case 'city-library':case 'city-temple':{
   const big=id==='city-library',r=big?27:17;
   s.box(-r-3,-r-3,2*r+6,2*r+6,5);s.box(-r,-r,2*r,2*r,27);
   for(const x of [-r-11,r-1])s.house(x,-r*.6,13,r*1.3,17,7);
   s.box(-r-2,-r-2,2*r+4,2*r+4,4,'plain',27);
   s.tower(0,0,r*.84,11,'dome',31);
   for(let i=0;i<4;i++)s.tower(-r+3+i*(2*r-6)/3,r+4,2.7,21,'bowl',5);
   s.arch(-r,r-3,2*r,5,23);s.house(-r-1,r-1,2*r+2,10,23,5,true);steps(r*1.65,r+9);break;
 }
 case 'city-academy':s.tower(0,0,14,5,'bowl');s.tower(0,0,10,41,'battlement',5);
   s.spiral(0,0,10,45);s.tower(0,0,12,7,'spire',46);s.ornament(0,0,71,true);break;
 case 'city-cottage':cottage(-17,-11,34,22,17);break;
 case 'city-hut':s.house(-12,-11,24,22,10,17);s.box(8,-6,5,6,25);s.box(-12,11,9,6,4);break;
 case 'city-townhouse':cottage(-22,-16,40,17,25);cottage(-22,0,18,20,16);break;
 case 'city-courtyard-house':case 'city-manor':{
   const noble=id==='city-manor';
   s.box(-24,-19,48,40,2);cottage(-24,-19,48,15,noble?28:17);
   cottage(-24,-5,13,24,noble?18:12);cottage(11,-5,13,21,15);
   s.wall(-12,19,14,3,5);s.wall(8,19,14,3,5);
   if(noble){s.tree(-6,9,5);s.tree(7,9,5);s.house(-2,-12,7,8,32,6);}break;
 }
 case 'city-rowhouses':for(let i=0;i<4;i++)cottage(-30+i*15,-10,15,20,15+(i%2)*4);break;
 case 'city-warehouse':cottage(-27,-13,53,22,16);s.box(-18,11,9,7,7,'timber');s.box(-7,12,7,7,5,'timber');break;
 case 'city-inn':cottage(-22,-19,40,22,29);cottage(-22,1,19,20,20);s.house(5,6,21,14,10,7);
   s.tower(-1,10,3,5,'bowl');s.tower(1,16,3,5,'bowl');break;
 case 'city-guildhall':cottage(-23,-15,45,14,23);cottage(-23,0,45,14,23);s.tower(12,9,7,36,'spire');break;
 case 'city-market-square':case 'city-covered-market':{
   const square=id==='city-market-square';s.box(-27,-22,54,44,2);
   for(const x of [-24,-6,12])for(const z of [-21,8])stall(x,z);
   if(square){s.cart(-8,-4);s.box(9,1,6,5,5,'timber');s.box(14,2,4,4,3,'timber');}break;
 }
 case 'city-plaza':case 'city-fountain-square':{
   const grand=id==='city-plaza',r=grand?55:37;s.pavement(r,!grand);fountain(grand?16:11);
   if(!grand)for(const x of [-17,17])for(const z of [-17,17])s.tree(x,z,4);break;
 }
 case 'city-crossroads':s.box(-34,-8,68,16,2);s.box(-8,-34,16,68,2);s.pavement(14,true);break;
 case 'city-stone-bridge':s.arch(-32,-9,64,18,17);for(const z of [-9,7])s.box(-32,z,64,2,4,'stone',17);break;
 case 'city-well':s.bucket(0,0,19);s.tower(0,0,11,9,'bowl');for(const x of [-9,9])s.box(x,-1,2,2,22,'timber');s.house(-13,-6,26,12,19,7,true);break;
 case 'city-park':
   s.box(-25,-18,50,36,2);s.wall(-24,15,20,2,4);s.wall(7,15,17,2,4);
   s.bench(-12,5);s.bench(8,4);
   for(const [x,z,r] of [[-14,-7,9],[0,-9,12],[14,-6,10],[-11,8,6]])s.tree(x,z,r);
   for(let i=0;i<4;i++)s.tree(3+i*5,11,4,'shrub');
   break;
 case 'city-oak':s.tree(0,0,23);break;
 case 'city-conifer':s.tree(0,0,21,'pine');break;
 case 'city-shrub':
   s.tree(-9,-2,9,'shrub');s.tree(0,1,11,'shrub');s.tree(11,2,8,'shrub');break;
 case 'city-cobblestone':s.road(false);break;
 case 'city-dirt-alley':s.road(true);break;
 case 'city-dock':s.box(-25,-5,48,10,4,'timber');s.box(17,-20,9,40,4,'timber');
   for(const x of [-22,0,21])for(const z of [-5,5])s.tower(x,z,2.5,7,'bowl');break;
 }
 return s.finish();
}
