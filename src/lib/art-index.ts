// Pure index builder shared by scripts/build-art-index.ts and the app.
// No Node APIs here: this module is reachable from client components.

export type ArtIndex = {
  patches: Record<string, string>;
  badges: Record<string, string>;
};

/** Best format first. */
const PREFERENCE = ["webp", "jpg", "png", "svg"] as const;

function pick(files: string[], dir: string): Record<string, string> {
  const best: Record<string, { rank: number; file: string }> = {};
  for (const file of files) {
    const match = /^(.+)\.([a-z0-9]+)$/i.exec(file);
    if (!match) continue;
    const [, slug, ext] = match;
    const rank = PREFERENCE.indexOf(ext.toLowerCase() as (typeof PREFERENCE)[number]);
    if (rank === -1) continue;
    if (!best[slug] || rank < best[slug].rank) best[slug] = { rank, file };
  }
  const out: Record<string, string> = {};
  for (const slug of Object.keys(best).sort()) out[slug] = `/${dir}/${best[slug].file}`;
  return out;
}

/** Maps file names in public/patches and public/badges to public URLs, one per slug. */
export function buildArtIndex(patchFiles: string[], badgeFiles: string[]): ArtIndex {
  return { patches: pick(patchFiles, "patches"), badges: pick(badgeFiles, "badges") };
}
