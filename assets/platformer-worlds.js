const floor = (ranges) => ranges.map(([x, end]) => [x, 342, end - x]);

export const PRISM_FIELD_TOP = 320;
export const PRISM_CORE_RADIUS = 24;
export const PRISM_KEEPER = Object.freeze({
  firstVolley: 1.28,
  warning: 0.58,
  recovery: 1.28,
  pause: 0.82,
});

function prismLane(turn) {
  return turn % 2 ? { high: true, shotY: 260, coreY: 315 } : { high: false, shotY: 326, coreY: 264 };
}

export function prismKeeperState(boss) {
  if (!boss.prism) return null;
  const open = boss.age < boss.prism.openUntil;
  return {
    phase: open ? "open" : boss.wait <= PRISM_KEEPER.warning ? "warning" : "guarded",
    ...prismLane(boss.turn - Number(open)),
  };
}

export const worlds = [
  {
    name: "Prism Gardens",
    tip: "Jump into all three question crystals. Fire at prism relays to shut off their floor fields, or jump over them.",
    boss: "Prism Keeper",
    attack:
      "The shield opens after each volley. Jump and fire at the high core after low pulses. Stay grounded and fire at the low core after high pulses.",
    palette: ["#0b2640", "#275c69", "#a7f5bd", "#184c52", "#40be9e"],
    width: 1840,
    arena: 1380,
    platforms: [
      ...floor([
        [0, 365],
        [460, 821],
        [910, 1840],
      ]),
      [200, 285, 145],
      [409, 309, 95],
      [607, 267, 147],
      [985, 274, 151],
    ],
    crystals: [
      [268, 245],
      [673, 225],
      [1060, 234],
    ],
    bridges: [[361, 342, 103], [817, 342, 97]],
    enemies: [[170, 327, 32], [601, 304, 37, 15], [770, 327, 31], [1171, 312, 31, 13]],
    relays: [
      { x: 556, y: 317, start: 504, w: 60 },
      { x: 1269, y: 317, start: 1207, w: 70 },
    ],
    tunnel: { x: 785, name: "Quartz Hollow" },
    zones: [],
    pattern: ({ x, y, turn, prism }) => {
      // Resume older fights with the pattern they started with.
      if (!prism) return [{ y: y + (turn % 2 ? 32 : -56), vx: -225, vy: 0 }];
      const { high, shotY } = prismLane(turn);
      return [
        { x, y: shotY, vx: -245, vy: 0 },
        { x: x + (high ? 58 : 43), y: shotY, vx: -245, vy: 0 },
      ];
    },
  },
  {
    name: "Magnet Switchyard",
    tip: "The marked conveyor belts pull you sideways while you’re on the ground.",
    boss: "Relay Hauler",
    attack:
      "Sends a quick pair down the track. Make one jump clear both pulses.",
    palette: ["#26182e", "#704353", "#ffd693", "#55404e", "#db9165"],
    width: 1920,
    arena: 1440,
    platforms: [
      ...floor([
        [0, 470],
        [601, 935],
        [1078, 1920],
      ]),
      [185, 300, 168],
      [452, 302, 148],
      [675, 262, 166],
      [913, 292, 150],
      [1160, 280, 143],
    ],
    crystals: [
      [253, 257],
      [745, 222],
      [1218, 238],
    ],
    bridges: [[466, 342, 139], [931, 342, 151]],
    enemies: [[160, 327, 38], [410, 327, 34], [830, 327, 37], [1300, 327, 31]],
    tunnel: { x: 878, name: "Maintenance Shaft" },
    zones: [
      { x: 300, w: 155, type: "belt", force: 80 },
      { x: 770, w: 152, type: "belt", force: -75 },
    ],
    pattern: ({ x, turn }) => [
      { y: 324, vx: -255, vy: 0 },
      { x: x + 44, y: turn % 2 ? 305 : 324, vx: -255, vy: 0 },
    ],
  },
  {
    name: "Tidal Archive",
    tip: "You slide on wet stone. Release the controls early when approaching a gap.",
    boss: "Pressure Eye",
    attack: "Lobs two bubbles in an arc. Watch where they will land.",
    palette: ["#102248", "#215c83", "#a6e8ff", "#1d4365", "#5da2d1"],
    width: 1880,
    arena: 1400,
    platforms: [
      ...floor([
        [0, 308],
        [439, 790],
        [914, 1190],
        [1318, 1880],
      ]),
      [220, 302, 143],
      [393, 283, 130],
      [580, 268, 146],
      [763, 303, 148],
      [950, 259, 147],
      [1142, 286, 162],
    ],
    crystals: [
      [274, 263],
      [650, 229],
      [1032, 218],
    ],
    bridges: [[304, 342, 139], [786, 342, 132], [1186, 342, 136]],
    enemies: [[165, 303, 45, 16], [350, 255, 37, 15], [735, 310, 41, 17], [1245, 268, 55, 16]],
    tunnel: { x: 1110, name: "Sunken Reading Room" },
    zones: [],
    glide: true,
    pattern: ({ y }) => [
      { y, vx: -240, vy: -165, gravity: 220 },
      { y, vx: -160, vy: -230, gravity: 236 },
    ],
  },
  {
    name: "Ember Foundry",
    tip: "Rising air in the amber columns gives your jumps extra lift.",
    boss: "Thermal Warden",
    attack:
      "Drops embers on your last position. Move when you see them overhead.",
    palette: ["#2f152b", "#803b51", "#ffe48e", "#64374b", "#ef845d"],
    width: 1930,
    arena: 1440,
    platforms: [
      ...floor([
        [0, 265],
        [399, 756],
        [902, 1194],
        [1318, 1930],
      ]),
      [147, 292, 144],
      [274, 283, 145],
      [485, 261, 145],
      [745, 260, 163],
      [994, 244, 147],
      [1180, 280, 150],
    ],
    crystals: [
      [213, 254],
      [556, 220],
      [1060, 206],
    ],
    bridges: [[261, 342, 142], [752, 342, 154], [1190, 342, 132]],
    enemies: [[165, 290, 34, 20], [414, 250, 36, 19], [704, 317, 44, 13], [1250, 250, 47, 22]],
    tunnel: { x: 709, name: "Boiler Gallery" },
    zones: [
      { x: 264, w: 132, type: "lift" },
      { x: 760, w: 145, type: "lift" },
      { x: 1150, w: 160, type: "lift" },
    ],
    pattern: ({ playerX }) =>
      [-55, 16, 90].map((offset, i) => ({
        x: playerX + offset,
        y: 74 - i * 24,
        vx: 0,
        vy: 205,
      })),
  },
  {
    name: "Signal Spire",
    tip: "Cross the marked beams while they’re dim. Their warning light comes on before they fire.",
    boss: "Broadcast Core",
    attack:
      "Fans pulses toward your position. Move after it fires to slip between them.",
    palette: ["#1b1a46", "#4a3b83", "#e3c7ff", "#383568", "#ac8cf4"],
    width: 2000,
    arena: 1500,
    platforms: [
      ...floor([
        [0, 284],
        [419, 760],
        [927, 1202],
        [1353, 2000],
      ]),
      [149, 295, 149],
      [270, 267, 150],
      [587, 261, 159],
      [752, 252, 181],
      [970, 247, 145],
      [1214, 286, 148],
    ],
    crystals: [
      [219, 254],
      [665, 221],
      [1054, 209],
    ],
    bridges: [[280, 342, 143], [756, 342, 175], [1198, 342, 159]],
    enemies: [[165, 302, 42, 13], [420, 290, 45, 22], [840, 205, 53, 18], [1190, 310, 66, 14]],
    tunnel: { x: 712, name: "Relay Basement" },
    zones: [
      { x: 495, w: 18, type: "beam" },
      { x: 1134, w: 18, type: "beam", offset: 1.1 },
    ],
    pattern: ({ x, y, playerX, playerY }) => {
      const aim = Math.atan2(playerY - y, Math.min(-1, playerX - x));
      return [-0.29, 0, 0.29].map((offset) => ({
        vx: Math.cos(aim + offset) * 220,
        vy: Math.sin(aim + offset) * 220,
      }));
    },
  },
];

export const bonusWorlds = {
  relay: {
    ...worlds[1],
    base: 1,
    name: "Night Freight",
    tip: "Use the freight lifts to cross two long breaks in the rail deck.",
    boss: "Night Marshal",
    palette: ["#10203d", "#43416f", "#ffd6a0", "#2a3657", "#a36f9f"],
    width: 1940,
    arena: 1470,
    platforms: [
      ...floor([[0, 307], [485, 788], [983, 1235], [1372, 1940]]),
      [184, 285, 132], [299, 260, 198], [560, 258, 152],
      [777, 280, 219], [1012, 267, 155], [1215, 292, 175],
    ],
    crystals: [[248, 244], [621, 219], [1092, 227]],
    bridges: [[303, 342, 186], [784, 342, 203], [1231, 342, 145]],
    enemies: [[161, 327, 32], [550, 319, 47, 16], [907, 254, 42, 10], [1323, 263, 38, 19]],
    tunnel: { x: 741, name: "Dispatch Bunker" },
    zones: [{ x: 307, w: 179, type: "lift" }, { x: 1028, w: 192, type: "belt", force: 105 }],
  },
  kestrel: {
    ...worlds[3],
    base: 3,
    name: "Cinder Observatory",
    tip: "Save your second jump for the suspended platforms and time your crossing through the beam.",
    boss: "Ash Lens",
    palette: ["#1e1739", "#783c68", "#ffc7a2", "#423156", "#e29b89"],
    width: 2000,
    arena: 1510,
    platforms: [
      ...floor([[0, 272], [415, 675], [850, 1115], [1376, 2000]]),
      [152, 275, 153], [324, 243, 142], [537, 257, 165],
      [674, 233, 175], [833, 214, 124], [1030, 261, 155],
      [1156, 206, 122], [1286, 260, 146],
    ],
    crystals: [[226, 236], [600, 216], [1214, 165]],
    bridges: [[268, 342, 151], [671, 342, 183], [1185, 238, 191]],
    enemies: [[177, 297, 36, 14], [478, 308, 43, 15], [935, 192, 43, 15], [1320, 224, 42, 17]],
    tunnel: { x: 1006, name: "Lens Vault" },
    zones: [{ x: 274, w: 141, type: "lift" }, { x: 960, w: 18, type: "beam" }, { x: 1170, w: 193, type: "lift" }],
  },
};

export function beamState(time, offset = 0) {
  const cycle = (time + offset) % 3.4;
  return cycle >= 2.55 ? "live" : cycle >= 2.05 ? "warning" : "off";
}
