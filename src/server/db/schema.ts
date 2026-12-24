import { boolean, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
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

export const shareLink = pgTable("share_link", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  enabled: boolean("enabled").notNull().default(true),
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
