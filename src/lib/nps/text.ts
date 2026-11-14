const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntity(match: string, body: string): string {
  if (body[0] === "#") {
    const hex = body[1] === "x" || body[1] === "X";
    const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
    try {
      return String.fromCodePoint(code);
    } catch {
      return match;
    }
  }
  return NAMED[body.toLowerCase()] ?? match;
}

/**
 * NPS fields are documented as plain text but sometimes carry HTML tags and entities.
 * Strips tags (line-ending tags become newlines), decodes the common entities in one pass
 * (so "&amp;lt;" ends up as "&lt;", not "<"), and tidies whitespace. Newlines are kept
 * because the park page shows them as paragraphs. The result is only ever rendered as text.
 */
export function cleanNpsText(input: string): string {
  return input
    .replace(/<\s*br\s*\/?\s*>|<\/\s*(?:p|div|li)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, decodeEntity)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
