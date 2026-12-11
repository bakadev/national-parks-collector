"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { useAccount } from "@/components/session-collection-provider";
import { ShareDialog } from "@/components/share/share-dialog";
import { footerLink } from "@/components/site-footer-styles";
import { cn } from "@/lib/utils";

/** "Your account" links: an empty 44px slot while loading, Sign in for guests, Account and Sign out when signed in. */
export function FooterAccountLinks() {
  const { status, signOut } = useAccount();
  const router = useRouter();
  if (status === "loading") return <li aria-hidden className="min-h-11 md:min-h-8" />;
  if (status === "signed-in") {
    return (
      <>
        <li>
          <Link href="/account" className={footerLink}>
            Account
          </Link>
        </li>
        <li>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.push("/");
            }}
            className={cn(footerLink, "w-full text-left")}
          >
            Sign out
          </button>
        </li>
      </>
    );
  }
  return (
    <li>
      <SignInButton variant="link" className={cn(footerLink, "w-full font-normal text-inherit")} />
    </li>
  );
}

export function FooterShareButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(footerLink, "w-full text-left")}>
        Share your collection
      </button>
      <ShareDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
