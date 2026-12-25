"use client";

import { SignUpFrame } from "@/components/nudge/sign-up-frame";
import { Patch } from "@/components/patch";
import { signInWithGoogle } from "@/lib/auth-client";
import { getPark } from "@/lib/parks";

/** Asks a guest who wants more than the whole collection to sign up. Their parks come along as at any sign-up. */
export function SharePrompt({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <SignUpFrame
      open={open}
      onOpenChange={onOpenChange}
      art={<Patch slug={slug} name={getPark(slug)?.name ?? slug} collected size="md" />}
      title="Make your share your own"
      description="Sign up to show off one park, badge or state and to download images. It’s free, and the parks you’ve collected come with you."
      onContinue={() => void signInWithGoogle()}
    />
  );
}
