import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { useSession, signIn, signOut, deleteUser } = authClient;

/** Starts Google sign-in, returning to the current page unless told otherwise. */
export async function signInWithGoogle(callbackURL?: string): Promise<void> {
  await authClient.signIn.social({
    provider: "google",
    callbackURL: callbackURL ?? location.pathname + location.search,
  });
}
