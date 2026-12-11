export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // A production server with missing sign-in settings fails at startup, not on its first request.
    // `next dev` skips this: there, .env.local is optional.
    if (process.env.NODE_ENV === "production") (await import("./server/env")).serverEnv();
    await (await import("./server/db/migrate")).runMigrations();
  }
}
