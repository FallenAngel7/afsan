export const themes = {
  classic: {
    name:'اطلس کلاسیک', sea:['#184e68','#0b2538'], land:['#c8b683','#b6a86e','#9f945c'],
    shore:['#2dd4bf61','#67e8f98c','#fef3c7d9'], cliff:['#2a1c14','#593e2b'],
    grain:.35, vignette:.45, river:'#497c8c', highlight:'#b7e8ed', road:'#f0dcad', border:'#a76f57',
    biomes:{grassland:'#a6bc79',desert:'#dfbf7c',snow:'#e0eeee',forest:'#366d4b',volcanic:'#705052',park:'#8fb06a'},
    ink:'#263a32', paper:'#f5edce',
  },
  parchment: {
    name:'پوست قدیمی', sea:['#abc0ac','#788f80'], land:['#ead5a1','#d8bb82','#be9c64'],
    shore:['#879f897a','#ddd2a19c','#fbebbed9'], cliff:['#443423','#674a30'],
    grain:.68,vignette:.19,river:'#526d66',highlight:'#bbcfb6',road:'#825d37',border:'#9b6444',
    biomes:{grassland:'#acab73',desert:'#d6a662',snow:'#ede5c8',forest:'#708058',volcanic:'#8d6c58',park:'#a3a86c'},
    ink:'#463222',paper:'#fbefcf',
  },
  ink: {
    name:'جوهر و کاغذ',sea:['#f7f7f7','#e6e6e6'],land:['#eeeeee','#dddddd','#cccccc'],
    shore:['#70707042','#33333366','#171717cc'],cliff:['#222222','#545454'],
    grain:.17,vignette:.06,river:'#353535',highlight:'#eeeeee',road:'#444444',border:'#595959',
    biomes:{grassland:'#bbbbbb',desert:'#a8a8a8',snow:'#ffffff',forest:'#707070',volcanic:'#414141',park:'#c9c9c9'},
    ink:'#222222',paper:'#ffffff',
  },
  dark: {
    name:'فانتزی تاریک',sea:['#172633','#080b11'],land:['#626574','#454552','#30313e'],
    shore:['#92505c69','#ca996983','#e3bc85c4'],cliff:['#120f16','#34242d'],
    grain:.48,vignette:.62,river:'#576776',highlight:'#c5ac8c',road:'#c8a165',border:'#b56a76',
    biomes:{grassland:'#626c66',desert:'#968467',snow:'#b3b7c1',forest:'#3c5751',volcanic:'#945862',park:'#566c5c'},
    ink:'#f0dbb1',paper:'#241e27',
  },
};
export type ThemeId = keyof typeof themes;
export function themeKey(id:unknown):ThemeId {
  return typeof id==='string' && Object.hasOwn(themes,id) ? id as ThemeId : 'classic';
}
export function resolveTheme(id:unknown) {
  return themes[themeKey(id)];
}
export const labelPresets = [
  {name:'قاره / پادشاهی',fontFamily:'Lalezar',fontSize:44},
  {name:'منطقه / دریا',fontFamily:'Noto Naskh Arabic',fontSize:32},
  {name:'شهر / مکان',fontFamily:'Vazirmatn',fontSize:20},
];
