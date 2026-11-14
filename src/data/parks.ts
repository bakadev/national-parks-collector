import type { RegionId } from "@/data/regions";

export type Park = {
  slug: string;
  name: string;
  states: string[];
  npsParkCode: string;
  lat: number;
  lng: number;
  established: number;
  acres: number;
  region: RegionId;
  pinOffset?: { dx: number; dy: number };
};

// The 63 U.S. National Parks, alphabetical by slug.
// lat/lng: Wikipedia "List of national parks of the United States" (NPS API was down).
// established (year designated a national park) and acres: same Wikipedia table.
export const PARKS: readonly Park[] = [
  { slug: "acadia", name: "Acadia", states: ["ME"], npsParkCode: "acad", lat: 44.35, lng: -68.21, established: 1919, acres: 49071, region: "northeast" },
  { slug: "american-samoa", name: "American Samoa", states: ["AS"], npsParkCode: "npsa", lat: -14.25, lng: -170.68, established: 1988, acres: 8257, region: "islands" },
  { slug: "arches", name: "Arches", states: ["UT"], npsParkCode: "arch", lat: 38.68, lng: -109.57, established: 1971, acres: 76679, region: "southwest", pinOffset: { dx: 6, dy: -6 } },
  { slug: "badlands", name: "Badlands", states: ["SD"], npsParkCode: "badl", lat: 43.75, lng: -102.5, established: 1978, acres: 242756, region: "midwest" },
  { slug: "big-bend", name: "Big Bend", states: ["TX"], npsParkCode: "bibe", lat: 29.25, lng: -103.25, established: 1944, acres: 801163, region: "southwest" },
  { slug: "biscayne", name: "Biscayne", states: ["FL"], npsParkCode: "bisc", lat: 25.65, lng: -80.08, established: 1980, acres: 172971, region: "southeast" },
  { slug: "black-canyon-of-the-gunnison", name: "Black Canyon of the Gunnison", states: ["CO"], npsParkCode: "blca", lat: 38.57, lng: -107.72, established: 1999, acres: 30780, region: "rockies" },
  { slug: "bryce-canyon", name: "Bryce Canyon", states: ["UT"], npsParkCode: "brca", lat: 37.57, lng: -112.18, established: 1928, acres: 35835, region: "southwest" },
  { slug: "canyonlands", name: "Canyonlands", states: ["UT"], npsParkCode: "cany", lat: 38.2, lng: -109.93, established: 1964, acres: 337598, region: "southwest" },
  { slug: "capitol-reef", name: "Capitol Reef", states: ["UT"], npsParkCode: "care", lat: 38.2, lng: -111.17, established: 1971, acres: 241905, region: "southwest" },
  { slug: "carlsbad-caverns", name: "Carlsbad Caverns", states: ["NM"], npsParkCode: "cave", lat: 32.17, lng: -104.44, established: 1930, acres: 46766, region: "southwest", pinOffset: { dx: 7, dy: -5 } },
  { slug: "channel-islands", name: "Channel Islands", states: ["CA"], npsParkCode: "chis", lat: 34.01, lng: -119.42, established: 1980, acres: 249561, region: "pacific" },
  { slug: "congaree", name: "Congaree", states: ["SC"], npsParkCode: "cong", lat: 33.78, lng: -80.78, established: 2003, acres: 26693, region: "southeast" },
  { slug: "crater-lake", name: "Crater Lake", states: ["OR"], npsParkCode: "crla", lat: 42.94, lng: -122.1, established: 1902, acres: 183224, region: "pacific" },
  { slug: "cuyahoga-valley", name: "Cuyahoga Valley", states: ["OH"], npsParkCode: "cuva", lat: 41.24, lng: -81.55, established: 2000, acres: 32572, region: "midwest" },
  { slug: "death-valley", name: "Death Valley", states: ["CA", "NV"], npsParkCode: "deva", lat: 36.24, lng: -116.82, established: 1994, acres: 3408396, region: "pacific" },
  { slug: "denali", name: "Denali", states: ["AK"], npsParkCode: "dena", lat: 63.33, lng: -150.5, established: 1917, acres: 4740911, region: "alaska" },
  { slug: "dry-tortugas", name: "Dry Tortugas", states: ["FL"], npsParkCode: "drto", lat: 24.63, lng: -82.87, established: 1992, acres: 64701, region: "southeast" },
  { slug: "everglades", name: "Everglades", states: ["FL"], npsParkCode: "ever", lat: 25.32, lng: -80.93, established: 1934, acres: 1508939, region: "southeast" },
  { slug: "gates-of-the-arctic", name: "Gates of the Arctic", states: ["AK"], npsParkCode: "gaar", lat: 67.78, lng: -153.3, established: 1980, acres: 7523897, region: "alaska" },
  { slug: "gateway-arch", name: "Gateway Arch", states: ["MO"], npsParkCode: "jeff", lat: 38.63, lng: -90.19, established: 2018, acres: 91, region: "midwest" },
  { slug: "glacier", name: "Glacier", states: ["MT"], npsParkCode: "glac", lat: 48.8, lng: -114, established: 1910, acres: 1013126, region: "rockies" },
  { slug: "glacier-bay", name: "Glacier Bay", states: ["AK"], npsParkCode: "glba", lat: 58.5, lng: -137, established: 1980, acres: 3223383, region: "alaska" },
  { slug: "grand-canyon", name: "Grand Canyon", states: ["AZ"], npsParkCode: "grca", lat: 36.06, lng: -112.14, established: 1919, acres: 1201647, region: "southwest" },
  { slug: "grand-teton", name: "Grand Teton", states: ["WY"], npsParkCode: "grte", lat: 43.73, lng: -110.8, established: 1929, acres: 310044, region: "rockies" },
  { slug: "great-basin", name: "Great Basin", states: ["NV"], npsParkCode: "grba", lat: 38.98, lng: -114.3, established: 1986, acres: 77180, region: "pacific" },
  { slug: "great-sand-dunes", name: "Great Sand Dunes", states: ["CO"], npsParkCode: "grsa", lat: 37.73, lng: -105.51, established: 2004, acres: 107346, region: "rockies" },
  { slug: "great-smoky-mountains", name: "Great Smoky Mountains", states: ["NC", "TN"], npsParkCode: "grsm", lat: 35.68, lng: -83.53, established: 1934, acres: 522427, region: "southeast" },
  { slug: "guadalupe-mountains", name: "Guadalupe Mountains", states: ["TX"], npsParkCode: "gumo", lat: 31.92, lng: -104.87, established: 1972, acres: 86367, region: "southwest" },
  { slug: "haleakala", name: "Haleakalā", states: ["HI"], npsParkCode: "hale", lat: 20.72, lng: -156.17, established: 1961, acres: 33489, region: "islands" },
  { slug: "hawaii-volcanoes", name: "Hawaiʻi Volcanoes", states: ["HI"], npsParkCode: "havo", lat: 19.38, lng: -155.2, established: 1916, acres: 344812, region: "islands" },
  { slug: "hot-springs", name: "Hot Springs", states: ["AR"], npsParkCode: "hosp", lat: 34.51, lng: -93.05, established: 1921, acres: 5554, region: "midwest" },
  { slug: "indiana-dunes", name: "Indiana Dunes", states: ["IN"], npsParkCode: "indu", lat: 41.6533, lng: -87.0524, established: 2019, acres: 15349, region: "midwest" },
  { slug: "isle-royale", name: "Isle Royale", states: ["MI"], npsParkCode: "isro", lat: 48.1, lng: -88.55, established: 1940, acres: 571790, region: "midwest" },
  { slug: "joshua-tree", name: "Joshua Tree", states: ["CA"], npsParkCode: "jotr", lat: 33.79, lng: -115.9, established: 1994, acres: 795156, region: "pacific" },
  { slug: "katmai", name: "Katmai", states: ["AK"], npsParkCode: "katm", lat: 58.5, lng: -155, established: 1980, acres: 3674529, region: "alaska" },
  { slug: "kenai-fjords", name: "Kenai Fjords", states: ["AK"], npsParkCode: "kefj", lat: 59.92, lng: -149.65, established: 1980, acres: 669650, region: "alaska" },
  { slug: "kings-canyon", name: "Kings Canyon", states: ["CA"], npsParkCode: "seki", lat: 36.8, lng: -118.55, established: 1940, acres: 461901, region: "pacific" },
  { slug: "kobuk-valley", name: "Kobuk Valley", states: ["AK"], npsParkCode: "kova", lat: 67.55, lng: -159.28, established: 1980, acres: 1750716, region: "alaska" },
  { slug: "lake-clark", name: "Lake Clark", states: ["AK"], npsParkCode: "lacl", lat: 60.97, lng: -153.42, established: 1980, acres: 2619816, region: "alaska" },
  { slug: "lassen-volcanic", name: "Lassen Volcanic", states: ["CA"], npsParkCode: "lavo", lat: 40.49, lng: -121.51, established: 1916, acres: 106589, region: "pacific" },
  { slug: "mammoth-cave", name: "Mammoth Cave", states: ["KY"], npsParkCode: "maca", lat: 37.18, lng: -86.1, established: 1941, acres: 72473, region: "southeast" },
  { slug: "mesa-verde", name: "Mesa Verde", states: ["CO"], npsParkCode: "meve", lat: 37.18, lng: -108.49, established: 1906, acres: 52485, region: "rockies" },
  { slug: "mount-rainier", name: "Mount Rainier", states: ["WA"], npsParkCode: "mora", lat: 46.85, lng: -121.75, established: 1899, acres: 236382, region: "pacific" },
  { slug: "new-river-gorge", name: "New River Gorge", states: ["WV"], npsParkCode: "neri", lat: 38.07, lng: -81.08, established: 2020, acres: 7021, region: "northeast" },
  { slug: "north-cascades", name: "North Cascades", states: ["WA"], npsParkCode: "noca", lat: 48.7, lng: -121.2, established: 1968, acres: 504781, region: "pacific" },
  { slug: "olympic", name: "Olympic", states: ["WA"], npsParkCode: "olym", lat: 47.97, lng: -123.5, established: 1938, acres: 922649, region: "pacific" },
  { slug: "petrified-forest", name: "Petrified Forest", states: ["AZ"], npsParkCode: "pefo", lat: 35.07, lng: -109.78, established: 1962, acres: 221390, region: "southwest" },
  { slug: "pinnacles", name: "Pinnacles", states: ["CA"], npsParkCode: "pinn", lat: 36.48, lng: -121.16, established: 2013, acres: 26686, region: "pacific" },
  { slug: "redwood", name: "Redwood", states: ["CA"], npsParkCode: "redw", lat: 41.3, lng: -124, established: 1968, acres: 138999, region: "pacific" },
  { slug: "rocky-mountain", name: "Rocky Mountain", states: ["CO"], npsParkCode: "romo", lat: 40.4, lng: -105.58, established: 1915, acres: 265848, region: "rockies" },
  { slug: "saguaro", name: "Saguaro", states: ["AZ"], npsParkCode: "sagu", lat: 32.25, lng: -110.5, established: 1994, acres: 92877, region: "southwest" },
  { slug: "sequoia", name: "Sequoia", states: ["CA"], npsParkCode: "seki", lat: 36.43, lng: -118.68, established: 1890, acres: 404063, region: "pacific", pinOffset: { dx: -6, dy: 10 } },
  { slug: "shenandoah", name: "Shenandoah", states: ["VA"], npsParkCode: "shen", lat: 38.53, lng: -78.35, established: 1935, acres: 200446, region: "northeast" },
  { slug: "theodore-roosevelt", name: "Theodore Roosevelt", states: ["ND"], npsParkCode: "thro", lat: 46.97, lng: -103.45, established: 1978, acres: 70447, region: "midwest" },
  { slug: "virgin-islands", name: "Virgin Islands", states: ["VI"], npsParkCode: "viis", lat: 18.33, lng: -64.73, established: 1956, acres: 15052, region: "islands" },
  { slug: "voyageurs", name: "Voyageurs", states: ["MN"], npsParkCode: "voya", lat: 48.5, lng: -92.88, established: 1975, acres: 218222, region: "midwest" },
  { slug: "white-sands", name: "White Sands", states: ["NM"], npsParkCode: "whsa", lat: 32.78, lng: -106.17, established: 2019, acres: 146344, region: "southwest" },
  { slug: "wind-cave", name: "Wind Cave", states: ["SD"], npsParkCode: "wica", lat: 43.57, lng: -103.48, established: 1903, acres: 33971, region: "midwest" },
  { slug: "wrangell-st-elias", name: "Wrangell–St. Elias", states: ["AK"], npsParkCode: "wrst", lat: 61, lng: -142, established: 1980, acres: 8323146, region: "alaska" },
  { slug: "yellowstone", name: "Yellowstone", states: ["ID", "MT", "WY"], npsParkCode: "yell", lat: 44.6, lng: -110.5, established: 1872, acres: 2219791, region: "rockies" },
  { slug: "yosemite", name: "Yosemite", states: ["CA"], npsParkCode: "yose", lat: 37.83, lng: -119.5, established: 1890, acres: 761748, region: "pacific" },
  { slug: "zion", name: "Zion", states: ["UT"], npsParkCode: "zion", lat: 37.3, lng: -113.05, established: 1919, acres: 147243, region: "southwest" },
];
