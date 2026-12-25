import { boolean, foreignKey, index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { session, user } from "./auth-schema";

export * from "./auth-schema";

export const collectedPark = pgTable(
  "collected_park",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parkSlug: text("park_slug").notNull(),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.parkSlug] })],
);

/** Parks someone wants to visit. Private to the account; a collected park has no row here. */
export const wishlistedPark = pgTable(
  "wishlisted_park",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parkSlug: text("park_slug").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.parkSlug] })],
);

/**
 * One trip to a collected park, as precisely as the person remembers it. Private to the account, but for what
 * the owner puts on their shared page. It belongs to the collected park, so it goes with the park or the account.
 */
export const visit = pgTable(
  "visit",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    parkSlug: text("park_slug").notNull(),
    year: integer("year").notNull(),
    month: integer("month"),
    /** Never without a month. */
    day: integer("day"),
    note: text("note").notNull().default(""),
    /** The owner chose to put this note on their shared page. Never true without a note. */
    public: boolean("public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("visit_user_park_idx").on(table.userId, table.parkSlug),
    foreignKey({
      name: "visit_collected_park_fk",
      columns: [table.userId, table.parkSlug],
      foreignColumns: [collectedPark.userId, collectedPark.parkSlug],
    }).onDelete("cascade"),
  ],
);

export const shareLink = pgTable("share_link", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  /** The link opens only while this is on, and it starts off: opening the share page must not share anything. */
  enabled: boolean("enabled").notNull().default(false),
  /** True once the owner has shared or used the switch, so "never used" and "turned off" stay apart. */
  used: boolean("used").notNull().default(false),
  showName: boolean("show_name").notNull().default(true),
  showMap: boolean("show_map").notNull().default(true),
  showMilestones: boolean("show_milestones").notNull().default(true),
  /** Visit counts and dates. Off until chosen, unlike the rest. */
  showVisits: boolean("show_visits").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * A brand-new account's one-time right to merge the guest parks it was created
 * with. Written when Better Auth creates the user, bound to the session created
 * with it (so a later sign-in can't use it) and consumed by the merge, so an
 * existing account is never altered by a guest collection.
 */
export const signupMerge = pgTable("signup_merge", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => session.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
