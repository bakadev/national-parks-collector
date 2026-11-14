/** "Nov 14, 2026": the date format for collected and unlocked dates. */
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export const formatCollectedDate = (iso: string | Date): string => dateFormat.format(new Date(iso));
