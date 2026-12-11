"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { toast } from "sonner";
import { useAccount } from "@/components/session-collection-provider";

export const SIGN_OUT_ERROR = "Couldn’t sign out. Try again.";

/** Signs out and goes home; on failure stays put and says so. */
export function useSignOut(): () => Promise<void> {
  const { signOut } = useAccount();
  const router = useRouter();
  return useCallback(async () => {
    try {
      await signOut();
    } catch {
      toast.error(SIGN_OUT_ERROR, { id: "sign-out-error" });
      return;
    }
    router.push("/");
  }, [signOut, router]);
}
