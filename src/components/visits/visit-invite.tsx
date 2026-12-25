"use client";

import { Check } from "lucide-react";
import { SignInButton } from "@/components/account/sign-in-button";

const POINTS = ["Record each visit, even if you only remember the year", "Keep notes that stay private unless you share them"];

/** What a guest sees in place of visits. */
export function VisitInvite() {
  return (
    <div className="flex flex-col gap-3.5 border-t border-border pt-4">
      <h3 className="font-display text-xl font-semibold">Remember every trip</h3>
      <ul className="flex flex-col gap-2 text-[15px]">
        {POINTS.map((point) => (
          <li key={point} className="flex gap-2.5">
            <Check aria-hidden className="mt-0.5 size-[18px] shrink-0 text-primary" />
            {point}
          </li>
        ))}
      </ul>
      <SignInButton label="Continue with Google" />
      <p className="text-[13px] text-muted-foreground">Free. The parks you’ve collected come with you.</p>
    </div>
  );
}
