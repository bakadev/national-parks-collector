import { createAuthClient } from "better-auth/react";
import { toast } from "sonner";

export const authClient = createAuthClient();

export const { useSession, signIn, signOut, deleteUser } = authClient;

export const SIGN_IN_ERROR = "Couldn’t start sign-in. Try again.";

/** Starts Google sign-in, returning to the current page unless told otherwise. */
export async function signInWithGoogle(callbackURL?: string): Promise<void> {
  let failed: boolean;
  try {
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: callbackURL ?? location.pathname + location.search,
    });
    failed = !!error;
  } catch {
    failed = true;
  }
  if (failed) toast.error(SIGN_IN_ERROR, { id: "sign-in-error" });
}
