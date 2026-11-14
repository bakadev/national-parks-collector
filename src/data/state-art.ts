/** Where to crop a park's art inside a state: a focal point (0–1 across and down the art) and a zoom. */
export type ArtFocus = { x: number; y: number; zoom?: number };

/**
 * Crop hints for the map's state-complete art, per park and state. The focal point lands on the
 * centre of the state's bounding box (as far as covering the box allows); `zoom` (default 1,
 * cover-fit) enlarges the art around it. A park with art but no entry is centred at zoom 1, so
 * new art needs no code change. Tuned by eye on the home map.
 */
export const STATE_ART_FOCUS: Partial<Record<string, Partial<Record<string, ArtFocus>>>> = {
  // Zoom 1.1 trims the poster's cream margin; centred keeps the Great White Throne and the river.
  zion: { UT: { x: 0.5, y: 0.5, zoom: 1.1 } },
  // Montana takes a ~45%-tall band: the peaks' lower slopes, the lake and the goat, above the
  // poster's lower panel.
  glacier: { MT: { x: 0.5, y: 0.48, zoom: 1.1 } },
  // The panhandle takes the sunset sky, the peninsula the palms and the marsh.
  everglades: { FL: { x: 0.5, y: 0.5, zoom: 1.1 } },
};
