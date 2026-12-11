"use client";

import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

type Props = {
  variant?: "header" | "primary" | "link";
  label?: string;
  /** Where Google sends the person back to. Defaults to the current page. */
  callbackURL?: string;
  className?: string;
};

export function SignInButton({ variant = "primary", label = "Sign in", callbackURL, className }: Props) {
  const start = () => void signInWithGoogle(callbackURL);

  if (variant === "header") {
    // Icon-only below 480px so the wordmark keeps its single line beside it.
    return (
      <button
        type="button"
        onClick={start}
        aria-label={label}
        className={cn(
          "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary/90 min-[480px]:px-3.5 dark:text-primary-foreground",
          focusRing,
          className,
        )}
      >
        <LogIn aria-hidden className="size-[18px] min-[480px]:hidden" />
        <span className="hidden min-[480px]:inline">{label}</span>
      </button>
    );
  }
  if (variant === "link") {
    return (
      <button
        type="button"
        onClick={start}
        className={cn("rounded-sm font-semibold text-primary underline-offset-4 hover:underline", focusRing, className)}
      >
        {label}
      </button>
    );
  }
  return (
    <Button type="button" onClick={start} className={cn("h-11 w-full rounded-full px-4 font-semibold", className)}>
      {label}
    </Button>
  );
}
