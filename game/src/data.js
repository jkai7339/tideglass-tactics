// Tideglass Tactics — static data: terrain, unit classes, the three maps.
// Terrain legend (one char per tile):
//   .  sand flat (elev 0)        ,  tidal basin (elev -1, floods first)
//   s  shallow pool (elev 0, slow) c  coral cover (elev 0, -20% to be hit)
//   k  kelp bed (elev 0, cover, slow)  h  dune (elev 1)
//   ^  glass spire (elev 2)      #  basalt rock (impassable, grants cover next to it)
//   ~  deep water (impassable)   B  drowned bell shrine (elev 2, cover)
//   o  tide pearl on sand (step on it: the whole party mends 3)

export const TILE = 64, COLS = 12, ROWS = 9;
export const OX = 256, OY = 88;              // board origin on the 1280x720 canvas
export const TIDE_PHASES = ['LOW TIDE', 'TIDE RISING', 'HIGH TIDE', 'TIDE EBBING'];

export const TERRAIN = {
  '.': { name: 'Sand flat',    elev: 0,  cost: 1, cover: 0 },
  ',': { name: 'Tidal basin',  elev: -1, cost: 2, cover: 0, basin: true },
  's': { name: 'Shallow pool', elev: 0,  cost: 2, cover: 0 },
  'c': { name: 'Coral cover',  elev: 0,  cost: 1, cover: 20 },
  'k': { name: 'Kelp bed',     elev: 0,  cost: 2, cover: 20 },
  'h': { name: 'Dune',         elev: 1,  cost: 1, cover: 0 },
  '^': { name: 'Glass spire',  elev: 2,  cost: 2, cover: 0 },
  '#': { name: 'Basalt rock',  elev: 1,  cost: 99, cover: 0, solid: true },
  '~': { name: 'Deep water',   elev: -2, cost: 99, cover: 0, solid: true, deep: true },
  'B': { name: 'Bell shrine',  elev: 2,  cost: 2, cover: 15 },
  'o': { name: 'Tide pearl',   elev: 0,  cost: 1, cover: 0, pearl: true },
};

// Every class: a silhouette, a job, one signature ability that moves people.
// The whole game is about where a unit ends its turn when the water comes.
export const CLASSES = {
  warden:    { name: 'Warden',    glyph: 'W', hp: 30, move: 4, atk: 8, def: 2, range: 1, speed: 5,
               ability: 'Shove',    abilityText: 'Push a foe 2 tiles. Slamming a wall or the flood hurts.',
               blurb: 'A shield-wall of one. Decides who stands where.' },
  lancer:    { name: 'Lancer',    glyph: 'L', hp: 23, move: 5, atk: 7, def: 1, range: 2, speed: 7,
               ability: 'Pierce',   abilityText: 'Spear through the target into the tile behind it.',
               blurb: 'Strikes over the front line, never beside it.' },
  tidecaller:{ name: 'Tidecaller',glyph: 'T', hp: 20, move: 4, atk: 6, def: 1, range: 3, speed: 6,
               ability: 'Riptide',  abilityText: 'Drag a foe 2 tiles toward you — into the basin, ideally.',
               blurb: 'The sea listens. Enemies end up where she points.' },
  scout:     { name: 'Scout',     glyph: 'S', hp: 21, move: 6, atk: 6, def: 1, range: 1, speed: 9,
               ability: 'Mark',     abilityText: 'Mark a foe at range 3: every hit on it deals +3.',
               blurb: 'First to move, first to point at what dies.' },
  husk:      { name: 'Reef Husk', glyph: 'H', hp: 14, move: 4, atk: 5, def: 1, range: 1, speed: 4,
               ability: 'Snap',     abilityText: 'A crab-thing in a drowned sailor’s coat.',
               blurb: 'It remembers being crew. It does not care.' },
  spitter:   { name: 'Spitter',   glyph: 'P', hp: 12, move: 4, atk: 4, def: 0, range: 3, speed: 6,
               ability: 'Venom',    abilityText: 'Its spit leaves a sting that bites next turn.',
               blurb: 'An eel with opinions, delivered at range.' },
  brute:     { name: 'Basalt Brute', glyph: 'B', hp: 30, move: 3, atk: 8, def: 2, range: 1, speed: 3,
               ability: 'Heave',    abilityText: 'Shoves its victim 2 tiles. Counters when struck.',
               blurb: 'A harbour statue that walked off its plinth.' },
  bellkeeper:{ name: 'Bellkeeper',glyph: 'K', hp: 38, move: 4, atk: 7, def: 2, range: 2, speed: 5,
               ability: 'Toll',     abilityText: 'The bell tolls: everyone beside it is hurled back.',
               blurb: 'It rings for the drowned. It would like company.' },
};

export const PARTY = [
  { cls: 'warden',     name: 'Mara' },
  { cls: 'lancer',     name: 'Ivo' },
  { cls: 'tidecaller', name: 'Sef' },
  { cls: 'scout',      name: 'Nia' },
];

// Maps read west (party) to east (enemy). Basins (,), are the tide's roads:
// dry and slow at low tide, striped with warning as it rises, then drowning.
export const MAPS = [
  {
    title: 'I · The Shallows',
    intro: 'Reef husks nest in the pearl beds. Learn the water: striped basins flood next round.',
    rows: [
      '..c....,,..~',
      '.h..,c.,.h.~',
      '....,,..c..~',
      '.o..,,##...~',
      '..h.,,,,c.h~',
      '....,,..#..~',
      '.c..,s.,..h~',
      '..h.,,c.,...',
      '....o...c.h.',
    ],
    partyAt: [[1, 2], [1, 4], [0, 5], [2, 6]],
    foes: [
      { cls: 'husk', name: 'Husk', at: [8, 2] },
      { cls: 'husk', name: 'Husk', at: [9, 5] },
      { cls: 'spitter', name: 'Spitter', at: [10, 3] },
      { cls: 'husk', name: 'Husk', at: [8, 7] },
    ],
  },
  {
    title: 'II · Reef Gate',
    intro: 'A brute holds the gate between two basins. Shove it into the flood, or climb and shoot down.',
    rows: [
      '~..h.,,c..h.',
      '~.c..,..,c..',
      '..h.,,##.,h.',
      '.o.,,,..,c..',
      '..c.,,h^,...',
      '....,,..,k..',
      '.h..,s.,,..o',
      '..c.,,##.h..',
      '....,,..c...',
    ],
    partyAt: [[1, 1], [2, 4], [1, 6], [2, 7]],
    foes: [
      { cls: 'brute', name: 'Gate Brute', at: [7, 4] },
      { cls: 'husk', name: 'Husk', at: [9, 2] },
      { cls: 'spitter', name: 'Spitter', at: [10, 5] },
      { cls: 'husk', name: 'Husk', at: [8, 7] },
      { cls: 'husk', name: 'Husk', at: [10, 1] },
    ],
  },
  {
    title: 'III · The Drowned Bell',
    intro: 'The Bellkeeper tolls from its shrine. Drag it down, mark it, and do not stand in the basin.',
    rows: [
      '..h.,,~..c..',
      '.c..,~,.h.B.',
      '....,,..#...',
      '.o..,,k..,h.',
      '..h.,,,,^...',
      '....,,..k.c.',
      '.c..,s.,#...',
      '..h.,,c..h.o',
      '....,,...c..',
    ],
    partyAt: [[1, 2], [2, 4], [1, 6], [2, 7]],
    foes: [
      { cls: 'bellkeeper', name: 'Bellkeeper', at: [10, 1] },
      { cls: 'brute', name: 'Basalt Brute', at: [8, 4] },
      { cls: 'spitter', name: 'Spitter', at: [9, 6] },
      { cls: 'husk', name: 'Husk', at: [8, 2] },
      { cls: 'husk', name: 'Husk', at: [7, 7] },
      { cls: 'spitter', name: 'Spitter', at: [10, 8] },
    ],
  },
];

export const UPGRADES = [
  { id: 'hull',  title: 'Salt-Hardened', text: 'Every hero +6 max HP and mends 6 now.' },
  { id: 'edge',  title: 'Glass Edges',   text: 'Every hero +1 attack. The forecast tells the truth.' },
  { id: 'boots', title: 'Eelskin Boots', text: 'Every hero +1 move. Basins cost you nothing extra.' },
];
