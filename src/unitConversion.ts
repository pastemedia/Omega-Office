// Factors are expressed in one reference unit per physical quantity.
// Exact spellings take priority over prefix parsing (e.g. min and mmHg).
type Unit = {
  kind: string;
  factor: number;
  offset: number;
  prefix: boolean;
  power: number;
};
const units = new Map<string, Unit>();
function register(
  kind: string,
  entries: Record<string, number>,
  metric = "",
  power = 1,
) {
  const allowed = metric.split(" ");
  for (const [aliases, factor] of Object.entries(entries)) {
    for (const name of aliases.split(" "))
      units.set(name, {
        kind,
        factor,
        prefix: allowed.includes(name),
        power,
        offset: 0,
      });
  }
}
const foot = 0.3048,
  inch = 0.0254,
  mile = 1609.344,
  year = 31557600,
  gallon = 0.003785411784,
  pound = 0.45359237;
register(
  "length",
  {
    m: 1,
    in: inch,
    ft: foot,
    yd: 3 * foot,
    mi: mile,
    Nmi: 1852,
    ang: 1e-10,
    ell: 1.143,
    ly: 299792458 * year,
    "parsec pc": 3.085677581491367e16,
    "Picapt Pica": inch / 72,
    pica: inch / 6,
    survey_mi: (5280 * 1200) / 3937,
  },
  "m ang ly parsec pc",
);
register(
  "mass",
  {
    g: 0.001,
    sg: 14.5939029372064,
    lbm: pound,
    ozm: pound / 16,
    u: 1.6605390666e-27,
    grain: pound / 7000,
    cwt: 100 * pound,
    "uk_cwt lcwt hweight": 112 * pound,
    stone: 14 * pound,
    ton: 2000 * pound,
    "uk_ton LTON brton": 2240 * pound,
  },
  "g u",
);
register(
  "time",
  { yr: year, day: 86400, hr: 3600, "mn min": 60, "sec s": 1 },
  "sec s",
);
register(
  "pressure",
  {
    "Pa p": 1,
    "atm at": 101325,
    mmHg: 133.322387415,
    psi: 6894.757293168,
    Torr: 101325 / 760,
  },
  "Pa p atm at mmHg",
);
register(
  "force",
  { N: 1, dyn: 1e-5, dy: 1e-5, lbf: 4.4482216152605, pond: 0.00980665 },
  "N dyn dy pond",
);
register(
  "energy",
  {
    J: 1,
    e: 1e-7,
    c: 4.184,
    cal: 4.1868,
    "eV ev": 1.602176634e-19,
    "HPh hh": 2684519.53769617,
    "Wh wh": 3600,
    flb: 1.3558179483314,
    "BTU btu": 1055.05585262,
  },
  "J e c cal eV ev Wh wh",
);
register("power", { "W w": 1, "HP h": 745.69987158227, PS: 735.49875 }, "W w");
register("magnetism", { T: 1, ga: 0.0001 }, "T ga");
register(
  "speed",
  {
    "m/s m/sec": 1,
    "m/h m/hr": 1 / 3600,
    mph: mile / 3600,
    kn: 1852 / 3600,
    admkn: (6080 * foot) / 3600,
  },
  "m/s m/sec m/h m/hr",
);
register("information", { bit: 1, byte: 8 }, "bit byte");
register(
  "area",
  {
    "m2 m^2": 1,
    "ft2 ft^2": foot ** 2,
    "in2 in^2": inch ** 2,
    "yd2 yd^2": (3 * foot) ** 2,
    "mi2 mi^2": mile ** 2,
    "Nmi2 Nmi^2": 1852 ** 2,
    "ang2 ang^2": 1e-20,
    "ly2 ly^2": (299792458 * year) ** 2,
    ha: 10000,
    ar: 100,
    uk_acre: 4046.8564224,
    us_acre: 43560 * (1200 / 3937) ** 2,
    Morgen: 2500,
    "Picapt2 Picapt^2 Pica2 Pica^2": (inch / 72) ** 2,
  },
  "m2 m^2 ang2 ang^2 ly2 ly^2",
  2,
);
register(
  "volume",
  {
    "m3 m^3": 1,
    "ft3 ft^3": foot ** 3,
    "in3 in^3": inch ** 3,
    "yd3 yd^3": (3 * foot) ** 3,
    "mi3 mi^3": mile ** 3,
    "Nmi3 Nmi^3": 1852 ** 3,
    "ang3 ang^3": 1e-30,
    "ly3 ly^3": (299792458 * year) ** 3,
    "Picapt3 Picapt^3 Pica3 Pica^3": (inch / 72) ** 3,
  },
  "m3 m^3 ang3 ang^3 ly3 ly^3",
  3,
);
register(
  "volume",
  {
    "l L lt": 0.001,
    gal: gallon,
    "pt us_pt": gallon / 8,
    qt: gallon / 4,
    cup: gallon / 16,
    oz: gallon / 128,
    tbs: gallon / 256,
    tsp: gallon / 768,
    tspm: 0.000005,
    uk_gal: 0.00454609,
    uk_qt: 0.00454609 / 4,
    uk_pt: 0.00454609 / 8,
    barrel: gallon * 42,
    bushel: 2150.42 * inch ** 3,
    "GRT regton": 100 * foot ** 3,
    MTON: 40 * foot ** 3,
  },
  "l L lt",
);
register(
  "temperature",
  { "C cel": 1, "F fah": 5 / 9, "K kel": 1, Rank: 5 / 9, Reau: 1.25 },
  "K kel",
);
for (const alias of ["K", "kel", "Rank"]) units.get(alias)!.offset = -273.15;
for (const alias of ["F", "fah"]) units.get(alias)!.offset = -32 * (5 / 9);
const prefixes: Record<string, number> = {
  Y: 24,
  Z: 21,
  E: 18,
  P: 15,
  T: 12,
  G: 9,
  M: 6,
  k: 3,
  h: 2,
  da: 1,
  e: 1,
  d: -1,
  c: -2,
  m: -3,
  u: -6,
  n: -9,
  p: -12,
  f: -15,
  a: -18,
  z: -21,
  y: -24,
};
function parse(name: string) {
  if (units.has(name)) return units.get(name);
  const binary = /^([KMGTPEZY])i(bit|byte)$/.exec(name);
  if (binary)
    return {
      ...units.get(binary[2])!,
      factor:
        1024 ** ("KMGTPEZY".indexOf(binary[1]) + 1) *
        (binary[2] === "bit" ? 1 : 8),
    };
  const prefix = name.startsWith("da") ? "da" : name[0];
  const base = units.get(name.slice(prefix?.length));
  if (base?.prefix && Number.isFinite(prefixes[prefix]))
    return {
      ...base,
      factor: base.factor * 10 ** (prefixes[prefix] * base.power),
    };
}
export function convertUnit(value: number, from: string, to: string) {
  const a = parse(from),
    b = parse(to);
  if (!a || !b || a.kind !== b.kind) return;
  if (a.offset !== b.offset) {
    const scaled = value * a.factor;
    const offset = a.offset - b.offset;
    const sum = scaled + offset;
    return Math.abs(sum) <=
      Number.EPSILON * 2 * Math.max(Math.abs(scaled), Math.abs(offset))
      ? 0
      : sum / b.factor;
  }
  return value * (a.factor / b.factor);
}
