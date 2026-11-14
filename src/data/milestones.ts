export type MilestoneId = "first" | "ten" | "q" | "f" | "all" | "m5" | "ak" | "b48";

export type MilestoneRule = { kind: "count"; n: number } | { kind: "set"; slugs: string[] };

export type Milestone = {
  id: MilestoneId;
  name: string;
  howTo: string;
  rule: MilestoneRule;
};

// Milestones are derived from the collected set and never stored.
export const MILESTONES: Milestone[] = [
  { id: "first", name: "First park", howTo: "Collect your first national park.", rule: { kind: "count", n: 1 } },
  { id: "ten", name: "10 parks", howTo: "Collect 10 national parks.", rule: { kind: "count", n: 10 } },
  { id: "q", name: "25 parks", howTo: "Collect 25 national parks.", rule: { kind: "count", n: 25 } },
  { id: "f", name: "50 parks", howTo: "Collect 50 national parks.", rule: { kind: "count", n: 50 } },
  { id: "all", name: "All 63", howTo: "Collect every national park.", rule: { kind: "count", n: 63 } },
  {
    id: "m5",
    name: "Mighty 5",
    howTo: "Collect all 5 of Utah's national parks.",
    rule: { kind: "set", slugs: ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"] },
  },
  {
    id: "ak",
    name: "Last Frontier",
    howTo: "Collect all 8 Alaska national parks.",
    rule: {
      kind: "set",
      slugs: [
        "denali",
        "gates-of-the-arctic",
        "glacier-bay",
        "katmai",
        "kenai-fjords",
        "kobuk-valley",
        "lake-clark",
        "wrangell-st-elias",
      ],
    },
  },
  {
    id: "b48",
    name: "Beyond the Lower 48",
    howTo: "Collect all 12 parks outside the lower 48.",
    rule: {
      kind: "set",
      slugs: [
        "denali",
        "gates-of-the-arctic",
        "glacier-bay",
        "katmai",
        "kenai-fjords",
        "kobuk-valley",
        "lake-clark",
        "wrangell-st-elias",
        "haleakala",
        "hawaii-volcanoes",
        "american-samoa",
        "virgin-islands",
      ],
    },
  },
];
