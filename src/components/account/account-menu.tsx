"use client";

import Link from "next/link";
import { useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SignInButton } from "@/components/account/sign-in-button";
import { useSignOut } from "@/components/account/use-sign-out";
import { useAccount } from "@/components/session-collection-provider";
import { cn } from "@/lib/utils";

const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const itemClass = "min-h-11 gap-2.5 rounded-lg px-2.5 text-sm font-medium md:min-h-9";

function AccountMenu({ name, image }: { name: string; image: string | null }) {
  const signOut = useSignOut();
  const [broken, setBroken] = useState<string | null>(null);
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className={cn(
          "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-foreground transition-colors hover:bg-accent data-popup-open:bg-accent",
          focusRing,
        )}
      >
        {image && broken !== image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Google photo, tiny
          <img
            src={image}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBroken(image)}
            className="size-full object-cover"
          />
        ) : (
          <span aria-hidden>{initial}</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-auto min-w-48 max-w-64 rounded-xl p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate px-2.5 pt-1.5 pb-1 text-sm font-semibold text-foreground">
            {name}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/account" />} className={itemClass}>
          <UserRound aria-hidden className="text-muted-foreground" />
          Account
        </DropdownMenuItem>
        <DropdownMenuItem
          className={itemClass}
          onClick={() => void signOut()}
        >
          <LogOut aria-hidden className="text-muted-foreground" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Header account slot: a 44px placeholder while loading, Sign in for guests, the avatar menu when signed in. */
export function AccountControl() {
  const { status, user } = useAccount();
  if (status === "loading") return <span aria-hidden className="size-11" />;
  if (status === "signed-in" && user) return <AccountMenu name={user.name} image={user.image} />;
  return <SignInButton variant="header" />;
}
