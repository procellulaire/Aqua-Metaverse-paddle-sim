export type Track = "lake" | "ocean";

export type Spot = {
  id: string;
  name: string;
  region: string;
  track: Track;
  lat: number;
  lng: number;
  marineLat: number;
  marineLng: number;
  timezone: string;
  waterLevelMsl: number;
  beachFacingDeg: number;
  idealSwellFromDeg: number;
  idealWindFromDeg: number;
  notes: string;
  bathyUrl: string;
};

export const SPOTS: Spot[] = [
  {
    id: "sandbanks",
    name: "Sandbanks",
    region: "Prince Edward County, Lake Ontario",
    track: "lake",
    lat: 43.898,
    lng: -77.292,
    marineLat: 43.85,
    marineLng: -77.3,
    timezone: "America/Toronto",
    waterLevelMsl: 74.6,
    beachFacingDeg: 250,
    idealSwellFromDeg: 225,
    idealWindFromDeg: 20,
    notes:
      "Outlet / Sandbanks beaches face west-southwest. Rideable surf is fetch-limited wind swell, usually from the southwest.",
    bathyUrl: "/data/bathy-sandbanks.json",
  },
  {
    id: "presquile",
    name: "Presqu'ile",
    region: "Brighton, Lake Ontario",
    track: "lake",
    lat: 43.992,
    lng: -77.742,
    marineLat: 43.95,
    marineLng: -77.73,
    timezone: "America/Toronto",
    waterLevelMsl: 74.6,
    beachFacingDeg: 190,
    idealSwellFromDeg: 200,
    idealWindFromDeg: 10,
    notes:
      "South and southwest beaches. A shallow nearshore shelf; south-southwest wind swell lines up better here than at Sandbanks.",
    bathyUrl: "/data/bathy-presquile.json",
  },
  {
    id: "nazare",
    name: "Nazaré",
    region: "Praia do Norte, Portugal",
    track: "ocean",
    lat: 39.608,
    lng: -9.086,
    marineLat: 39.6,
    marineLng: -9.12,
    timezone: "Europe/Lisbon",
    waterLevelMsl: 0,
    beachFacingDeg: 300,
    idealSwellFromDeg: 315,
    idealWindFromDeg: 90,
    notes:
      "Canyon-focused northwest groundswell. Model heights are offshore significant wave height, not the face height on the peak.",
    bathyUrl: "/data/bathy-nazare.json",
  },
  {
    id: "mavericks",
    name: "Mavericks",
    region: "Half Moon Bay, California",
    track: "ocean",
    lat: 37.494,
    lng: -122.499,
    marineLat: 37.49,
    marineLng: -122.53,
    timezone: "America/Los_Angeles",
    waterLevelMsl: 0,
    beachFacingDeg: 250,
    idealSwellFromDeg: 280,
    idealWindFromDeg: 70,
    notes: "West-northwest groundswell over a rocky reef. Long period and tide both matter.",
    bathyUrl: "/data/bathy-mavericks.json",
  },
  {
    id: "waimea",
    name: "Waimea Bay",
    region: "North Shore, Oahu",
    track: "ocean",
    lat: 21.642,
    lng: -158.066,
    marineLat: 21.67,
    marineLng: -158.12,
    timezone: "Pacific/Honolulu",
    waterLevelMsl: 0,
    beachFacingDeg: 315,
    idealSwellFromDeg: 320,
    idealWindFromDeg: 140,
    notes: "North-northwest winter groundswell. Bay focuses long-period swell onto the beach.",
    bathyUrl: "/data/bathy-waimea.json",
  },
  {
    id: "jaws",
    name: "Jaws / Peʻahi",
    region: "Maui",
    track: "ocean",
    lat: 20.943,
    lng: -156.298,
    marineLat: 20.95,
    marineLng: -156.32,
    timezone: "Pacific/Honolulu",
    waterLevelMsl: 0,
    beachFacingDeg: 340,
    idealSwellFromDeg: 330,
    idealWindFromDeg: 160,
    notes: "North Pacific groundswell on a deep reef. Outer reef breaks well beyond the beach.",
    bathyUrl: "/data/bathy-jaws.json",
  },
];

export function spotById(id: string): Spot {
  return SPOTS.find((s) => s.id === id) ?? SPOTS[0];
}
