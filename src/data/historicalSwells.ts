import type { Track } from "../spots";

export type SwellKind = "wind-swell" | "groundswell";

export type HistoricalSwell = {
  id: string;
  spotId: string;
  date: string;
  title: string;
  track: Track;
  swellKind: SwellKind;
  hsM: number;
  tpS: number;
  fromDeg: number;
  reconstructed: boolean;
  heightNote: string;
  source: string;
  sourceUrl: string;
};

export type SpotVideo = {
  spotId: string;
  title: string;
  url: string;
  channel: string;
  videoId: string;
};

export const HISTORICAL_SWELLS: HistoricalSwell[] = [
  {
    id: "sandbanks-2014-11-22",
    spotId: "sandbanks",
    date: "2014-11-22",
    title: "Richardson Beach session, Sandbanks",
    track: "lake",
    swellKind: "wind-swell",
    hsM: 1.36,
    tpS: 4.45,
    fromDeg: 230,
    reconstructed: true,
    heightNote:
      "Lake Swell Diaries reported 3–4 ft waves at Richardson Beach. Sim uses reconstructed ERA5 ocean Hs 1.36 m, Tp 4.45 s, from 230°.",
    source: "Lake Swell Diaries, Day 12, published 22 Nov 2014",
    sourceUrl: "https://www.lakeswelldiaries.com/post/103508087580/day-12-winter-weather-in-southeastern-ontario-is",
  },
  {
    id: "sandbanks-2009-10-07",
    spotId: "sandbanks",
    date: "2009-10-07",
    title: "Sandbanks wave session in 30–40 kt wind",
    track: "lake",
    swellKind: "wind-swell",
    hsM: 2.14,
    tpS: 5.95,
    fromDeg: 244,
    reconstructed: true,
    heightNote:
      "YouTube footage documents waves at Sandbanks on this date. Sim uses reconstructed ERA5 ocean Hs 2.14 m, Tp 5.95 s, from 244°.",
    source: "Nic Chapleau, Sandbanks Oct 7th, 2009",
    sourceUrl: "https://www.youtube.com/watch?v=XEdTtl6k3tQ",
  },
  {
    id: "presquile-2022-01-09",
    spotId: "presquile",
    date: "2022-01-09",
    title: "Winter surf at Presqu'ile Provincial Park",
    track: "lake",
    swellKind: "wind-swell",
    hsM: 2.26,
    tpS: 5.65,
    fromDeg: 263,
    reconstructed: true,
    heightNote:
      "Belleville Intelligencer reported large wind-driven swells at Presqu'ile on Sunday 9 Jan 2022. Sim uses reconstructed Open-Meteo marine Hs 2.26 m, Tp 5.65 s, from 263°.",
    source: "Belleville Intelligencer, 10 Jan 2022",
    sourceUrl: "https://www.intelligencer.ca/news/winter-surfers-brave-presquile-provincial-park-waters-on-lake-ontario",
  },
  {
    id: "nazare-2017-11-08",
    spotId: "nazare",
    date: "2017-11-08",
    title: "Nazaré XXL day, Rodrigo Koxa 80 ft ride",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 4.66,
    tpS: 11.5,
    fromDeg: 335,
    reconstructed: true,
    heightNote:
      "WSL judged Koxa's ridden wave at 80 ft (24.38 m). That is face height, not Hs. Sim uses reconstructed ERA5 ocean Hs 4.66 m, Tp 11.5 s, from 335°.",
    source: "World Surf League Big Wave Awards, 28 Apr 2018",
    sourceUrl: "https://www.worldsurfleague.com/posts/322040/2018-wsl-big-wave-awards-celebrate-world-record-for-biggest-wave-ever-surfed-pr",
  },
  {
    id: "nazare-2016-12-20",
    spotId: "nazare",
    date: "2016-12-20",
    title: "Inaugural Nazaré Challenge",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 3.86,
    tpS: 13.45,
    fromDeg: 307,
    reconstructed: true,
    heightNote:
      "WSL reported 30-to-40-foot faces. Sim uses reconstructed ERA5 ocean Hs 3.86 m, Tp 13.45 s, from 307°.",
    source: "World Surf League, Jamie Mitchell Makes History at Nazaré Challenge",
    sourceUrl: "https://www.worldsurfleague.com/posts/235582/jamie-mitchell-makes-history-at-nazare-challenge",
  },
  {
    id: "mavericks-2016-02-12",
    spotId: "mavericks",
    date: "2016-02-12",
    title: "Titans of Mavericks",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 4.41,
    tpS: 17.39,
    fromDeg: 279,
    reconstructed: true,
    heightNote:
      "NDBC 46012 peak significant wave height 4.41 m at 17.39 s. Direction 279° is reconstructed from ERA5 ocean.",
    source: "Mavericks contest chronology; NDBC station 46012",
    sourceUrl: "https://mavericksurfers.com/chronology/",
  },
  {
    id: "mavericks-2021-01-08",
    spotId: "mavericks",
    date: "2021-01-08",
    title: "Peter Mel Ride of the Year day at Mavericks",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 5.58,
    tpS: 16.0,
    fromDeg: 287,
    reconstructed: true,
    heightNote:
      "NDBC 46012 peak significant wave height 5.58 m at 16.0 s. Direction 287° is reconstructed from ERA5 ocean.",
    source: "World Surf League, 2021 Men's Ride of the Year: Peter Mel at Mavericks",
    sourceUrl: "https://www.youtube.com/watch?v=hOyMTaWx-B0",
  },
  {
    id: "mavericks-2026-11-25",
    spotId: "mavericks",
    date: "2026-11-25",
    title: "Massive Mavericks swell session",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 5.1,
    tpS: 14.0,
    fromDeg: 277,
    reconstructed: true,
    heightNote:
      "NDBC 46012 peak significant wave height 5.1 m at 14 s. Direction 277° is reconstructed from Open-Meteo marine. The session video described buoy readings around 20 ft at 16 s.",
    source: "Jeron Silva, ANOTHER MASSIVE DAY AT MAVERICKS, 25 Nov 2026; NDBC 46012",
    sourceUrl: "https://www.youtube.com/watch?v=6nzXw1r9K-A",
  },
  {
    id: "waimea-2016-02-25",
    spotId: "waimea",
    date: "2016-02-25",
    title: "Quiksilver in Memory of Eddie Aikau",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 6.68,
    tpS: 20.0,
    fromDeg: 324,
    reconstructed: true,
    heightNote:
      "WSL reported 45-to-55-foot faces. NDBC 51201 peak significant wave height 6.68 m at 20.0 s. Direction 324° is reconstructed from ERA5 ocean.",
    source: "World Surf League, Eddie Aikau called ON, 25 Feb 2016; NDBC 51201",
    sourceUrl: "https://www.worldsurfleague.com/posts/182645/quiksilver-in-memory-of-eddie-aikau-called-on",
  },
  {
    id: "waimea-2023-01-22",
    spotId: "waimea",
    date: "2023-01-22",
    title: "Eddie Aikau Big Wave Invitational",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 6.3,
    tpS: 18.18,
    fromDeg: 317,
    reconstructed: true,
    heightNote:
      "NDBC 51201 peak significant wave height 6.30 m at 18.18 s. Direction 317° is reconstructed from Open-Meteo marine.",
    source: "AP, Luke Shepardson wins The Eddie, 22 Jan 2023; NDBC 51201",
    sourceUrl: "https://apnews.com/article/sports-john-florence-hawaii-surfing-57725912ad9128d34cc09558a33311e5",
  },
  {
    id: "jaws-2015-12-06",
    spotId: "jaws",
    date: "2015-12-06",
    title: "Peʻahi Challenge at Jaws",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 4.31,
    tpS: 16.67,
    fromDeg: 340,
    reconstructed: true,
    heightNote:
      "NDBC 51205 peak significant wave height 4.31 m at 16.67 s. Direction 340° is reconstructed from ERA5 ocean.",
    source: "World Surf League Peʻahi Challenge highlights; NDBC 51205",
    sourceUrl: "https://www.youtube.com/watch?v=7AVO8kAOrA4",
  },
  {
    id: "jaws-2018-11-26",
    spotId: "jaws",
    date: "2018-11-26",
    title: "Jaws Challenge, contest held over 26–27 Nov",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 5.59,
    tpS: 18.18,
    fromDeg: 331,
    reconstructed: true,
    heightNote:
      "WSL reported 35-to-50-foot surf on 26 Nov and finished the contest on 27 Nov. NDBC 51205 peak on 27 Nov was 5.59 m at 18.18 s. Direction 331° is reconstructed from ERA5 ocean.",
    source: "World Surf League, 2018 Jaws Challenge; NDBC 51205",
    sourceUrl: "https://www.worldsurfleague.com/events/2018/mbwt/2887/jaws-challenge",
  },
  {
    id: "jaws-2019-12-12",
    spotId: "jaws",
    date: "2019-12-12",
    title: "cbdMD Jaws Big Wave Championships",
    track: "ocean",
    swellKind: "groundswell",
    hsM: 5.54,
    tpS: 16.67,
    fromDeg: 330,
    reconstructed: true,
    heightNote:
      "WSL recap described 50-foot surf. NDBC 51205 peak significant wave height 5.54 m at 16.67 s. Direction 330° is reconstructed from ERA5 ocean.",
    source: "World Surf League, cbdMD Jaws Big Wave Championships 2019; NDBC 51205",
    sourceUrl: "https://www.worldsurfleague.com/events/2019/mbwt/3130/cbdmd-jaws-big-wave-championships",
  },
];

export const SPOT_VIDEOS: SpotVideo[] = [
  {
    spotId: "sandbanks",
    videoId: "XEdTtl6k3tQ",
    title: "Sandbanks Oct 7th, 2009",
    channel: "Nic Chapleau",
    url: "https://www.youtube.com/watch?v=XEdTtl6k3tQ",
  },
  {
    spotId: "sandbanks",
    videoId: "9uq39PIrUnQ",
    title: "Sandbanks Windsurfing sept. 28th, 2009",
    channel: "Nic Chapleau",
    url: "https://www.youtube.com/watch?v=9uq39PIrUnQ",
  },
  {
    spotId: "nazare",
    videoId: "bgXAAxvytPU",
    title: "Rodrigo Koxa at Nazaré — 2018 Quiksilver XXL Biggest Wave Nominee",
    channel: "World Surf League",
    url: "https://www.youtube.com/watch?v=bgXAAxvytPU",
  },
  {
    spotId: "nazare",
    videoId: "AJUV9NhzvYA",
    title: "Biggest Wave of My Life — Rodrigo Koxa 08/11/2017 Nazaré",
    channel: "Rodrigo Koxa",
    url: "https://www.youtube.com/watch?v=AJUV9NhzvYA",
  },
  {
    spotId: "nazare",
    videoId: "Zw91nVQTH7A",
    title: "Nazaré Challenge 2016 Highlights",
    channel: "World Surf League",
    url: "https://www.youtube.com/watch?v=Zw91nVQTH7A",
  },
  {
    spotId: "nazare",
    videoId: "MFgPQi7emvM",
    title: "AWAKENING THE GIANTS — Nazare Nov 26",
    channel: "SURFING VISIONS",
    url: "https://www.youtube.com/watch?v=MFgPQi7emvM",
  },
  {
    spotId: "mavericks",
    videoId: "hOyMTaWx-B0",
    title: "2021 Men's Ride Of The Year Winner: Peter Mel At Mavericks",
    channel: "World Surf League",
    url: "https://www.youtube.com/watch?v=hOyMTaWx-B0",
  },
  {
    spotId: "mavericks",
    videoId: "6nzXw1r9K-A",
    title: "ANOTHER MASSIVE DAY AT MAVERICKS! | November 25, 2026",
    channel: "Jeron Silva",
    url: "https://www.youtube.com/watch?v=6nzXw1r9K-A",
  },
  {
    spotId: "waimea",
    videoId: "bJpa_60UlNE",
    title: "The 2023 Eddie Aikau Big Wave Invitational at Waimea Bay",
    channel: "Surfline",
    url: "https://www.youtube.com/watch?v=bJpa_60UlNE",
  },
  {
    spotId: "waimea",
    videoId: "OZKJVaP28sY",
    title: "2023 Eddie Aikau Invitational Highlights",
    channel: "Surfline",
    url: "https://www.youtube.com/watch?v=OZKJVaP28sY",
  },
  {
    spotId: "waimea",
    videoId: "JVtMWlosQrQ",
    title: "HOW WE SURVIVE SURFING 50FT WAIMEA BAY, BIGGEST SWELL OF THE SEASON!",
    channel: "Koa Rothman",
    url: "https://www.youtube.com/watch?v=JVtMWlosQrQ",
  },
  {
    spotId: "waimea",
    videoId: "gH-xW50rhCE",
    title: "WAIMEA BAY BIGGEST SWELL IN 10 YEARS!",
    channel: "Nathan Florence",
    url: "https://www.youtube.com/watch?v=gH-xW50rhCE",
  },
  {
    spotId: "jaws",
    videoId: "7AVO8kAOrA4",
    title: "Pe'ahi Challenge Highlights",
    channel: "World Surf League",
    url: "https://www.youtube.com/watch?v=7AVO8kAOrA4",
  },
  {
    spotId: "jaws",
    videoId: "t08M-W6bc_w",
    title: "Men's Jaws Challenge — FINAL",
    channel: "World Surf League",
    url: "https://www.youtube.com/watch?v=t08M-W6bc_w",
  },
];

export function swellsForSpot(spotId: string): HistoricalSwell[] {
  return HISTORICAL_SWELLS.filter((event) => event.spotId === spotId);
}

export function videosForSpot(spotId: string): SpotVideo[] {
  return SPOT_VIDEOS.filter((video) => video.spotId === spotId);
}

export function swellById(id: string): HistoricalSwell | undefined {
  return HISTORICAL_SWELLS.find((event) => event.id === id);
}
