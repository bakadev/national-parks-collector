// @vitest-environment node
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb, testDb } from "@/test/db";
import { collectedPark, shareLink, signupMerge, user, wishlistedPark } from "./schema";

describe("database schema", () => {
  beforeEach(resetDb);

  it("migrations create the app tables", async () => {
    const rows = await testDb().execute(
      sql`select table_name from information_schema.tables where table_schema='public'`,
    );
    expect(rows.rows.map((r) => r.table_name)).toEqual(
      expect.arrayContaining([
        "user",
        "session",
        "account",
        "verification",
        "collected_park",
        "share_link",
        "signup_merge",
        "wishlisted_park",
      ]),
    );
  });

  it("collected_park cascades when the user is deleted", async () => {
    const u = await createTestUser();
    await testDb()
      .insert(collectedPark)
      .values({ userId: u.id, parkSlug: "zion", collectedAt: new Date() });
    await testDb().delete(user).where(eq(user.id, u.id));
    expect(await testDb().select().from(collectedPark)).toHaveLength(0);
  });

  it("wishlisted_park cascades when the user is deleted", async () => {
    const u = await createTestUser();
    await testDb().insert(wishlistedPark).values({ userId: u.id, parkSlug: "zion", addedAt: new Date() });
    await testDb().delete(user).where(eq(user.id, u.id));
    expect(await testDb().select().from(wishlistedPark)).toHaveLength(0);
  });

  it("signup_merge cascades when the user is deleted", async () => {
    const u = await createTestUser();
    await testDb().insert(signupMerge).values({ userId: u.id });
    await testDb().delete(user).where(eq(user.id, u.id));
    expect(await testDb().select().from(signupMerge)).toHaveLength(0);
  });

  it("collected_park allows one row per user and park", async () => {
    const u = await createTestUser();
    const row = { userId: u.id, parkSlug: "zion", collectedAt: new Date() };
    await testDb().insert(collectedPark).values(row);
    await expect(testDb().insert(collectedPark).values(row)).rejects.toThrow();
  });

  it("share_link codes are unique", async () => {
    const a = await createTestUser();
    const b = await createTestUser();
    await testDb().insert(shareLink).values({ userId: a.id, code: "abc123" });
    await expect(
      testDb().insert(shareLink).values({ userId: b.id, code: "abc123" }),
    ).rejects.toThrow();
  });

  it("share_link starts off and unused, showing everything but visits", async () => {
    const u = await createTestUser();
    await testDb().insert(shareLink).values({ userId: u.id, code: "xyz789" });
    const [row] = await testDb().select().from(shareLink);
    expect(row).toMatchObject({ enabled: false, used: false, showName: true, showMap: true, showMilestones: true, showVisits: false });
  });
});
