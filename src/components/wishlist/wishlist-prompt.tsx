"use client";

import { SignUpFrame } from "@/components/nudge/sign-up-frame";
import { Patch } from "@/components/patch";
import { signInWithGoogle } from "@/lib/auth-client";
import { getPark } from "@/lib/parks";
import { clearIntent, rememberIntent } from "@/lib/wishlist-intent";

type WishlistPromptProps = { slug: string | null; open: boolean; onOpenChange(open: boolean): void };

/** Asks a guest who tried to save a park to sign up. The park is remembered only if they go ahead. */
export function WishlistPrompt({ slug, open, onOpenChange }: WishlistPromptProps) {
  const park = slug ? getPark(slug) : undefined;
  if (!park) return null;
  return (
    <SignUpFrame
      open={open}
      onOpenChange={(next) => {
        if (!next) clearIntent();
        onOpenChange(next);
      }}
      art={<Patch slug={park.slug} name={park.name} collected={false} size="md" />}
      title={`Save ${park.name} for later`}
      description="Sign up to keep a list of parks you want to visit. It’s free, and the parks you’ve collected come with you."
      onContinue={() => {
        rememberIntent(park.slug);
        void signInWithGoogle();
      }}
    />
  );
}
