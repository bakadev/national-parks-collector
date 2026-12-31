import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { testUtils } from "better-auth/plugins";
import { bindSignupMerge, grantSignupMerge } from "./collection-repo";
import { getDb } from "./db/client";
import * as schema from "./db/schema";
import { serverEnv } from "./env";
import { ipAddress } from "./request-limits";

let auth: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  const env = serverEnv();
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
      },
    },
    advanced: { ipAddress },
    user: { deleteUser: { enabled: true } },
    databaseHooks: {
      user: {
        create: {
          // Only a brand-new account may take in the guest parks it signed up with.
          after: async (user) => grantSignupMerge(user.id),
        },
      },
      session: {
        create: {
          // ...and only in the session it signed up in, not a later sign-in.
          after: async (session) => bindSignupMerge(session.userId, session.id),
        },
      },
    },
    // Unused here, and /update-user would bypass cleanDisplayName: names change through /api/me/profile.
    disabledPaths: ["/update-user", "/change-email"],
    plugins: [...(env.E2E_AUTH ? [testUtils()] : []), nextCookies()],
  });
}

/** The Better Auth instance, created on first use so builds need no secrets. */
export function getAuth() {
  return (auth ??= createAuth());
}

export type SessionUser = {
  id: string;
  /** The current session's id (the signup merge is tied to the session an account was created in). */
  sessionId: string;
  name: string;
  email: string;
  image: string | null;
};

/** The signed-in user for a request's headers, or null. */
export async function getSessionUser(headers: Headers): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, sessionId: session.session.id, name, email, image: image ?? null };
}
