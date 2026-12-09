/**
 * Landing-page photography. Every image is a cropped, colour-graded derivative of a photo from
 * Wikimedia Commons, stored locally in /public/media. Licences require attribution (and, for BY-SA,
 * that the derivative keeps the same licence): see the /credits page, which renders CREDITS.
 * Crops avoid manufacturer badges, number plates and identifiable faces.
 */
export type MediaName =
  | "hero"
  | "problem"
  | "approach"
  | "service"
  | "diagnostics"
  | "passenger"
  | "truck"
  | "generator"
  | "industrial"
  | "agri"
  | "moto"
  | "trust"
  | "final";

/** Available widths and the intrinsic size of the largest file (for layout stability). */
export const MEDIA: Record<MediaName, { widths: [number, number]; w: number; h: number }> = {
  hero: { widths: [1400, 2400], w: 2400, h: 1178 },
  problem: { widths: [900, 1400], w: 1400, h: 1556 },
  approach: { widths: [1200, 2000], w: 2000, h: 1334 },
  service: { widths: [800, 1200], w: 1200, h: 1438 },
  diagnostics: { widths: [900, 1400], w: 1400, h: 1258 },
  passenger: { widths: [640, 960], w: 960, h: 1202 },
  truck: { widths: [640, 960], w: 960, h: 1198 },
  generator: { widths: [640, 960], w: 960, h: 1200 },
  industrial: { widths: [640, 960], w: 960, h: 1200 },
  agri: { widths: [640, 960], w: 960, h: 1198 },
  moto: { widths: [640, 960], w: 960, h: 1194 },
  trust: { widths: [900, 1400], w: 1400, h: 1312 },
  final: { widths: [1400, 2400], w: 2400, h: 1600 },
};

export function mediaSrc(name: MediaName) {
  const { widths } = MEDIA[name];
  return {
    src: `/media/${name}-${widths[1]}.webp`,
    srcSet: widths.map((w) => `/media/${name}-${w}.webp ${w}w`).join(", "),
  };
}

export interface Credit {
  name: MediaName;
  usedFor: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
}

const BY2 = ["CC BY 2.0", "https://creativecommons.org/licenses/by/2.0/"] as const;
const BYSA2 = ["CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0/"] as const;
const BYSA4 = ["CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"] as const;
const CC0 = ["CC0 1.0 (public domain dedication)", "https://creativecommons.org/publicdomain/zero/1.0/"] as const;
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;

function credit(name: MediaName, usedFor: string, title: string, author: string, lic: readonly [string, string]): Credit {
  return { name, usedFor, title, author, license: lic[0], licenseUrl: lic[1], source: commons(title) };
}

export const CREDITS: Credit[] = [
  credit("hero", "Opening image", "Deepal S05, Koenigsplatz, IAA 2025, Munich (20250909-P1050675).jpg", "Matti Blume", BYSA4),
  credit("problem", "The problem", "Rusty brake disc and caliper shown on a vehicle parked on gravel near a road.jpg", "Shixart1985", BY2),
  credit("approach", "The FIXTRACE approach", "Dülmen, Wiesmann Sports Cars, Wiesmann GT MF5 -- 2018 -- 9562.jpg", "Dietmar Rabich", BYSA4),
  credit("service", "Proof of maintenance", "Car mechanic worker repairing suspension of lifted automobile at auto repair garage shop.jpg", "Shixart1985", BY2),
  credit("diagnostics", "Diagnostics", "Dashboard display showing warning lights in a vehicle during nighttime driving.jpg", "Shixart1985", BY2),
  credit("passenger", "Passenger vehicles", "Textures in a Mazda 323 from the driver's position.jpg", "W.carter", CC0),
  credit("truck", "Trucks and fleets", "Mercedes-Benz-LKW-P8196480.jpg", "ermell", BYSA4),
  credit("generator", "Generators", "Fort «Furggels» - Sulzer Diesel Generators (5050755264).jpg", "Kecko", BY2),
  credit("industrial", "Industrial equipment", "Lovol engine, Agritechnica 2023, Hanover (P1160318).jpg", "MB-one", BYSA4),
  credit("agri", "Agricultural machinery", "Pembrokeshire , Grassy Field ^ Tractor - geograph.org.uk - 3926870.jpg", "Lewis Clarke", BYSA2),
  credit("moto", "Motorcycles", "Honda VTX 1800 C 2007 - engine.jpg", "W.carter", CC0),
  credit("trust", "Trust layer", "Techno-Classica 2018, Essen (IMG 9751).jpg", "Matti Blume", BYSA4),
  credit("final", "Closing image", "Dülmen, Autobahn 43 (Leuster Weg) -- 2016 -- 0278.jpg", "Dietmar Rabich", BYSA4),
];
