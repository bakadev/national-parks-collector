/** True for `https://www.nps.gov/...` URLs (the only host we link to or load images from). */
export function isNpsUrl(url: string): boolean {
  return url.startsWith("https://www.nps.gov/");
}

/** True for an `https:` link on nps.gov or any of its subdomains (e.g. alert "More info" links). */
export function isNpsLink(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "nps.gov" || u.hostname.endsWith(".nps.gov"));
  } catch {
    return false;
  }
}
