// Solar-system reference data. Distances, body sizes and orbits in the 3D chart are illustrative;
// physical statistics below are rounded values for the named worlds, not model units.
// Figures: NASA NSSDCA Planetary Fact Sheet & JPL Solar System Dynamics. Saturn count follows NASA's newer listing.
export const DATA = [
  {
    id: "mercury", name: "Mercury", number: "01", kind: "TERRESTRIAL WORLD", accent: "#d6bca1", color: "#c9b7a0", size: 0.192, orbit: 5.5, period: 88, tilt: 0.034, day: 5.2, phase: 2.86, texture: "mercury.jpg",
    epithet: "Small world. Fast orbit. Long days.",
    description: "A close-up of sun-scorched rock, scored by craters and cut by towering cliffs. With almost no atmosphere to hold the heat, Mercury swings between scorching sunshine and a deep, icy cold.",
    diameter: [4879, "km"], orbitLength: [57.9, "million km"], orbitPeriod: "88 days", day: [1407.6, "hours"], temp: [167, "°C"],
    statNote: "Mean equatorial diameter · Temperature is the global average. Day is sidereal.",
    observedTitle: "A slow twist on its axis",
    observedDetail: "Mercury turns slowly as it races around the Sun. Its temperature swings by hundreds of degrees.", statKey: "rock", moons: []
  },
  {
    id: "venus", name: "Venus", number: "02", kind: "TERRESTRIAL WORLD", accent: "#efc590", color: "#e4b578", size: 0.302, orbit: 8.0, period: 224.7, tilt: -2.65, day: -5832.5, phase: 4.73, texture: "venus_surface.jpg",
    epithet: "A hidden world beneath a golden sky.",
    description: "Earth’s near-twin in size is wrapped in thick clouds of carbon dioxide and sulfuric acid. The greenhouse warmth at its surface is hot enough to melt lead.",
    diameter: [12104, "km"], orbitLength: [108.2, "million km"], orbitPeriod: "224.7 days", day: [-5832.5, "hours"], temp: [464, "°C"],
    statNote: "Mean equatorial diameter · The long rotation is retrograde (the minus sign).", observedTitle: "Cloud-wrapped from pole to pole",
    observedDetail: "Venus spins backwards compared with most planets, and one rotation takes longer than its year.", statKey: "cloud", moons: []
  },
  {
    id: "earth", name: "Earth", number: "03", kind: "THE BLUE PLANET", accent: "#9ed3d2", color: "#6399b0", size: 0.329, orbit: 11.1, period: 365.2, tilt: 23.4, day: 23.93, phase: 1.1, texture: "earth_daymap.jpg", clouds: "earth_clouds.jpg",
    epithet: "The only world known to harbor life.",
    description: "Oceans cover most of its surface, cloud bands drift above them, and a swirl of green and ocher marks the land. Life has shaped this thin, breathable shell for billions of years.",
    diameter: [12756, "km"], orbitLength: [149.6, "million km"], orbitPeriod: "365.2 days", day: [23.9, "hours"], temp: [15, "°C"],
    statNote: "Mean equatorial diameter · Surface temperature is the global average. Day is sidereal.",
    observedTitle: "Blue oceans, white weather",
    observedDetail: "Earth’s tilted axis helps shape the seasons. Its Moon is tidally locked, keeping one face toward us.", statKey: "cloud", moons: [
      { id: "luna", name: "Moon", size: 0.38, orbit: 1.34, period: 22, inc: 0.09, texture: "moon.jpg", color: "#cec8bd",
        blurb: "A cratered companion whose gravity helps raise our ocean tides. One hemisphere always faces Earth.",
        detail: "The Moon is tidally locked, so we never see its far side from the ground.", moonNote: "Its familiar near side is the side we generally see from Earth.", phase: 2.4 }
    ]
  },
  {
    id: "mars", name: "Mars", number: "04", kind: "TERRESTRIAL WORLD", accent: "#e7a283", color: "#bb7359", size: 0.25, orbit: 14.1, period: 687, tilt: 25.2, day: 24.62, phase: 5.45, texture: "mars.jpg",
    epithet: "A rusty frontier with a history.",
    description: "Iron-rich dust gives Mars its familiar color. Giant volcanoes, a canyon system that dwarfs Earth’s, and winding drainage-like features record a world with weather and flowing water long ago.",
    diameter: [6792, "km"], orbitLength: [228, "million km"], orbitPeriod: "687 days", day: [24.6, "hours"], temp: [-65, "°C"],
    statNote: "Mean diameter · Temperature is the global average. Day is sidereal.", observedTitle: "A tilt much like Earth’s",
    observedDetail: "Mars has seasons and polar ice that grows and shrinks. Its two tiny moons circle close to the planet.", statKey: "rock", moons: [
      { id: "phobos", name: "Phobos", size: 0.19, orbit: 1.03, period: 7.66, inc: 0.07, color: "#b2a28d", rock: true,
        blurb: "A tiny, irregular, crater-scarred moon. Phobos circles Mars closer than any other moon orbits its planet.",
        detail: "Its orbit is slowly closing in on Mars as it loses orbital energy to tides." },
      { id: "deimos", name: "Deimos", size: 0.135, orbit: 1.62, period: 30.3, inc: -0.1, color: "#c4b498", rock: true,
        blurb: "The smaller of Mars’s two irregular companions. It completes one full circuit around Mars every 30 hours.",
        detail: "Its orbit is very nearly circular and lies outside that of Phobos." }
    ]
  },
  {
    id: "jupiter", name: "Jupiter", number: "05", kind: "GAS GIANT", accent: "#e9c5a1", color: "#c49777", size: 0.80, orbit: 18.1, period: 4331, tilt: 3.1, day: 9.93, phase: 3.18, texture: "jupiter.jpg",
    epithet: "An entire system in one planet.",
    description: "A vast, banded sphere of hydrogen and helium, with a powerful magnetic field and a storm called the Great Red Spot. Its moons include a volcanic firework, an icy ocean candidate, and the largest moon in the solar system.",
    diameter: [142984, "km"], orbitLength: [778.5, "million km"], orbitPeriod: "4,331 days", day: [9.9, "hours"], temp: [-110, "°C"],
    statNote: "Mean diameter · Temperature is the cloud-top average. Day is sidereal. 115 known moons in NASA’s listing.",
    observedTitle: "A huge, fast-spinning system",
    observedDetail: "Jupiter’s rapid rotation bulges it at the equator. Its four large Galilean moons are featured here.", statKey: "cloud", moons: [
      { id: "io", name: "Io", size: 0.27, orbit: 1.27, period: 42.5, inc: 0.015, color: "#e7ce71", tint: [1.0, .87, .44],
        blurb: "The most volcanically active body known. Tidal flexing keeps Io’s interior hot and feeds hundreds of active volcanoes.",
        detail: "Its restless surface is coated in sulfur compounds." },
      { id: "europa", name: "Europa", size: 0.245, orbit: 1.61, period: 85.2, inc: -0.035, color: "#e1d6b8", tint: [1.00, .89, .64],
        blurb: "A smooth frozen shell split by long reddish fractures. Beneath it, a salty global ocean may contain more water than all of Earth’s oceans.",
        detail: "An active icy world and the destination of NASA’s Europa Clipper mission." },
      { id: "ganymede", name: "Ganymede", size: 0.35, orbit: 2.01, period: 172, inc: 0.02, color: "#b6afa2", tint: [1.0, .83, .63],
        blurb: "The largest moon in the solar system and the only moon known to generate its own magnetic field. It is bigger than the planet Mercury.",
        detail: "Long ridges and darker grooved terrain cross its surface." },
      { id: "callisto", name: "Callisto", size: 0.30, orbit: 2.40, period: 400.5, inc: -0.05, color: "#a59b90", tint: [1.0, .78, .57],
        blurb: "One of the most heavily cratered landscapes known. This dark, quiet world has changed little over billions of years.",
        detail: "Far outside the intense radiation belts closest to Jupiter." }
    ]
  },
  {
    id: "saturn", name: "Saturn", number: "06", kind: "GAS GIANT", accent: "#f2d19c", color: "#d4b584", size: 0.69, orbit: 25.4, period: 10747, tilt: 26.7, day: 10.66, phase: 4.5, texture: "saturn.jpg", ring: "saturn_ring.png",
    epithet: "A world surrounded by ice and light.",
    description: "Saturn’s rings are a broad, delicate necklace of ice and rock. Below them, the planet is a gas giant with winds, storms, and a remarkable collection of moons ranging from hazy Titan to fountain-spraying Enceladus.",
    diameter: [120536, "km"], orbitLength: [1432, "million km"], orbitPeriod: "10,747 days", day: [10.7, "hours"], temp: [-140, "°C"],
    statNote: "Mean planet diameter · Temperature is the cloud-top average. Ring is simplified. 274 known moons in NASA’s listing.",
    observedTitle: "A tilted ring system",
    observedDetail: "The rings are mostly water ice, and can be less than a kilometer thick in places.", statKey: "ring", moons: [
      { id: "enceladus", name: "Enceladus", size: 0.18, orbit: 2.27, period: 35.25, inc: 0.01, color: "#e0e9e7",
        blurb: "A bright icy shell hides a global subsurface ocean. Geysers near the south pole spray water vapor, ice grains, and organic molecules into space.",
        detail: "Those plumes help supply Saturn’s diffuse E ring." },
      { id: "rhea", name: "Rhea", size: 0.215, orbit: 2.62, period: 108.4, inc: -0.035, texture: "moon.jpg", color: "#bab5b0",
        blurb: "A cold, cratered world made mostly of water ice mixed with rock. Its thin oxygen–carbon-dioxide exosphere was detected by Cassini.",
        detail: "Rhea’s bright scars reflect a long history of impacts." },
      { id: "titan", name: "Titan", size: 0.36, orbit: 3.04, period: 382.7, inc: 0.015, color: "#e2ad68", tint: [1, .83, .57],
        blurb: "The only known moon with a substantial atmosphere. Under its orange haze, rivers, lakes and seas of liquid methane and ethane carve a familiar-looking landscape.",
        detail: "Titan is the second-largest natural satellite in the solar system." }
    ]
  },
  {
    id: "uranus", name: "Uranus", number: "07", kind: "ICE GIANT", accent: "#a8e0de", color: "#9acdd4", size: 0.46, orbit: 29.4, period: 30589, tilt: 97.8, day: -17.24, phase: 1.7, texture: "uranus.jpg",
    epithet: "An icy giant lying on its side.",
    description: "Methane in Uranus’s atmosphere helps give it a quiet cyan hue. Its extreme axial tilt makes the planet roll around the Sun, producing decades of continuous daylight and darkness at its poles.",
    diameter: [51118, "km"], orbitLength: [2867, "million km"], orbitPeriod: "30,589 days", day: [-17.2, "hours"], temp: [-195, "°C"],
    statNote: "Mean diameter · Temperature is the cloud-top average. Retrograde rotation means the minus sign.", observedTitle: "A sideways spinner",
    observedDetail: "Uranus’s 97.8° tilt turns its seasons upside down. It has 29 known moons in NASA’s listing.", statKey: "ice", moons: [
      { id: "titania", name: "Titania", size: 0.24, orbit: 1.91, period: 205.5, inc: 0.0, color: "#c6bfb5", tint: [1, .83, .59],
        blurb: "A gray, fractured, icy world and the largest Uranian moon. Huge rift canyons cut through a surface marked by impact craters.",
        detail: "Like nearly all its host planet’s major moons, Titania circles near Uranus’s tilted equator." },
      { id: "oberon", name: "Oberon", size: 0.22, orbit: 2.38, period: 323.3, inc: 0.015, color: "#afa295",
        blurb: "Uranus’s outermost major moon. Oberon’s ancient, heavily cratered crust has broad dark patches and occasional pale rays.",
        detail: "Its red-tinted ice surface was first seen in detail by Voyager 2 in 1986." }
    ]
  },
  {
    id: "neptune", name: "Neptune", number: "08", kind: "ICE GIANT", accent: "#93b9f3", color: "#5387d4", size: 0.44, orbit: 33.5, period: 59800, tilt: 28.3, day: 16.11, phase: 5.91, texture: "neptune.jpg",
    epithet: "A deep-blue world of fierce weather.",
    description: "The most distant planet is encircled by fast, high-altitude winds. Dark storm systems have come and gone in its blue atmosphere, while its largest moon, Triton, moves against the tide of Neptune’s other moons.",
    diameter: [49528, "km"], orbitLength: [4515, "million km"], orbitPeriod: "59,800 days", day: [16.1, "hours"], temp: [-200, "°C"],
    statNote: "Mean diameter · Temperature is the cloud-top average. Day is sidereal.", observedTitle: "The fastest planetary winds",
    observedDetail: "Measured wind speeds on Neptune can exceed 2,000 km/h.", statKey: "ice", moons: [
      { id: "triton", name: "Triton", size: 0.29, orbit: 1.93, period: 447.8, inc: 0.6, color: "#c7b9b1", tint: [1, .84, .67], reverse: true,
        blurb: "A pinkish, frost-covered world with a thin nitrogen atmosphere. Its cracked surface is made largely of nitrogen ice, and its backwards orbit may point to a captured origin.",
        detail: "Triton moves backward around Neptune compared with most other moons." }
    ]
  }
];

export const SUN = {
  id: "sun", name: "Sun", number: "00", kind: "OUR HOME STAR", accent: "#efbf80", color: "#ffbc71", subject: "sun", texture: "sun.jpg",
  epithet: "The engine and anchor of our neighborhood.",
  description: "A hot, glowing ball of plasma at the heart of the solar system. Its gravity holds the planets, moons, and countless smaller worlds in orbit, while its light powers Earth’s weather, oceans, and life.",
  diameter: [1392700, "km"], orbitLength: [null, ""], orbitPeriod: "—", day: [609.12, "hours"], temp: [5500, "°C"],
  statNote: "Approximate diameter · Average visible-surface temperature, not the hotter core. Day at the equator.",
  observedTitle: "A glowing plasma surface", observedDetail: "The Sun rotates, though not at the same rate everywhere.", statKey: "sun", moons: []
};

// Mean radii in km: JPL SSD planetary satellite physical parameters (with NASA lunar/Earth figures).
const RADII = {
  luna: 1737.4, phobos: 11.08, deimos: 6.2, io: 1821.49, europa: 1560.8, ganymede: 2631.2, callisto: 2410.3,
  enceladus: 252.1, rhea: 763.5, titan: 2574.76, titania: 788.9, oberon: 761.4, triton: 1352.6
};
const moons = DATA.flatMap(p => p.moons.map(m => {
  const moon = { ...m, id: `${p.id}.${m.id}`, moonKey: m.id, subject: p.id, parent: p.id, parentName: p.name, number: p.number,
    phase: m.phase ?? (p.id.length * 1.73 + m.id.length * .91) % 6.28,
    kind: `${p.name.toUpperCase()}’S MOON`, accent: m.color, color: m.color, orbitKind: "moon",
    diameter: [Math.round(RADII[m.id] * 2), "km approx."], orbitLength: [null, ""], orbitPeriod: `${m.period.toLocaleString("en-US", { maximumFractionDigits: 1 })} days`,
    day: [m.period * 24, "hours"], temp: null, statKey: m.rock ? "rock" : "moon", moons: [],
    statNote: `${m.name} orbits ${p.name}. An equivalent diameter is shown for irregular shapes. Sizes, separations and orbits in the 3D view are compressed and illustrative.`,
    observedTitle: `${m.name}, orbital period`, observedDetail: m.detail, description: m.blurb,
  };
  return moon;
}));
export const BODY_INDEX = Object.fromEntries([SUN, ...DATA.map(p => ({ ...p, subject: p.id, orbitKind: "planet" })), ...moons].map(b => [b.id, b]));
