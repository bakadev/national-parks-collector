"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { useSignOut } from "@/components/account/use-sign-out";
import { UserPhoto } from "@/components/account/user-photo";
import { pageWidthClass } from "@/components/page-width";
import { useAccount, type AccountUser } from "@/components/session-collection-provider";
import { useVisits } from "@/components/visits/visits-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PARKS } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { collectionCsv } from "@/lib/collection/export";
import { milestoneProgress, MILESTONES } from "@/lib/milestones";
import { statesWithParks } from "@/lib/parks";
import { completedStates } from "@/lib/states";
import { cn } from "@/lib/utils";
import { sortVisits, visitCount, visitDateLabel } from "@/lib/visits";
import { WISHLIST_LABEL } from "@/lib/wishlist";

const cardClass = "flex flex-col gap-3.5 rounded-2xl border border-border bg-(--park-surface) p-5";
/** Words on the left and a button on the right, once there is room. */
const rowCardClass = "md:flex-row md:items-center md:justify-between md:gap-6";
const titleClass = "font-display text-xl leading-tight font-semibold md:text-[26px]";
const linkClass =
  "rounded-sm font-semibold text-accent-text underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";
const noteClass = "text-sm text-muted-foreground";
const buttonClass = "h-11 shrink-0 rounded-full px-4 font-semibold";

/** Better Auth asks for a fresh sign-in before deleting (code SESSION_EXPIRED). */
function isSessionExpired(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === "SESSION_EXPIRED" || (typeof message === "string" && /session expired/i.test(message));
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 rounded-[18px] p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Who is signed in. The name is changed where it is used: on the Share page. */
function PersonCard({ user }: { user: AccountUser }) {
  const signOut = useSignOut();
  const { collected } = useCollection();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(cardClass, "gap-5")}>
      <div className="flex items-center gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-display text-2xl font-semibold">
          <UserPhoto name={user.name} image={user.image} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={titleId} className={cn(titleClass, "break-words")}>
            {user.name}
          </h2>
          <p className="text-[15px] break-all">{user.email}</p>
          <p className={noteClass}>Signed in with Google</p>
          {user.createdAt && (
            <p className={noteClass}>
              Collecting since{" "}
              {new Date(user.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </p>
          )}
        </div>
      </div>
      {/* With no parks yet, the Share page has no name to change. */}
      {collected.size > 0 && (
        <p className={noteClass}>
          Friends see this name when you share.{" "}
          <Link href="/share" className={linkClass}>
            Change it on the Share page
          </Link>
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" variant="outline" onClick={() => void signOut()} className={buttonClass}>
          Sign out
        </Button>
        <p className={noteClass}>Your parks stay saved to your account.</p>
      </div>
    </section>
  );
}

const TOTAL_STATES = statesWithParks().length;

function CollectionCard() {
  const { collected, data } = useCollection();
  const { visitsFor } = useVisits();
  const titleId = useId();
  const stats = useMemo(
    () => [
      { label: "Parks", value: collected.size, of: PARKS.length },
      { label: "States", value: completedStates(collected).length, of: TOTAL_STATES },
      {
        label: "Badges",
        value: MILESTONES.filter((m) => milestoneProgress(m, data).unlocked).length,
        of: MILESTONES.length,
      },
    ],
    [collected, data],
  );
  const trips = useMemo(() => {
    const [latest, ...rest] = sortVisits([...collected].flatMap((slug) => visitsFor(slug)));
    // To the month: this is a summary, not a diary entry.
    return latest && `${visitCount(rest.length + 1)}, ${rest.length > 0 ? "most recently" : "in"} ${visitDateLabel({ ...latest, day: null })}`;
  }, [collected, visitsFor]);
  return (
    <section aria-labelledby={titleId} className={cn(cardClass, "gap-5")}>
      <h2 id={titleId} className={titleClass}>
        Your collection
      </h2>
      <dl className="grid grid-cols-3 gap-3">
        {stats.map(({ label, value, of }) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-0.5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-display text-[30px] leading-[1.1] font-semibold tabular-nums md:text-[40px]">
              {value}
              <span className="text-base text-muted-foreground md:text-xl">{` / ${of}`}</span>
            </dd>
          </div>
        ))}
      </dl>
      {trips && <p className={noteClass}>{trips}</p>}
      <Link
        href="/collection"
        className={cn(buttonVariants({ variant: "outline" }), buttonClass, "mt-auto self-start")}
      >
        View collection
      </Link>
    </section>
  );
}

const FILE_NAME = "my-national-parks.csv";

function DataCard() {
  const { ready } = useAccount();
  const { data, collected, wishlisted } = useCollection();
  const { state, visitsFor } = useVisits();
  const empty = collected.size + wishlisted.size === 0;
  // A file without the visits would look like they were lost.
  const visitsKnown = state === "ready" || state === "off";

  const download = () => {
    const visits = Object.fromEntries([...collected].sort().map((slug) => [slug, visitsFor(slug)]));
    const url = URL.createObjectURL(new Blob([collectionCsv(data, visits)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = FILE_NAME;
    link.click();
    // Safari reads the file a moment after the click.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <section className={cn(cardClass, rowCardClass)}>
      <div className="flex flex-col gap-1">
        <h2 className={titleClass}>Your data</h2>
        <p className={noteClass}>
          {ready && empty
            ? "Collect a park first, then you can download your list."
            : state === "failed"
              ? "Couldn’t load your visits, so the download isn’t ready. Reload the page to try again."
              : `Your parks, visits and “${WISHLIST_LABEL}” list, with their dates and notes. Opens in any spreadsheet app.`}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={!ready || empty || !visitsKnown}
        onClick={download}
        className={cn(buttonClass, "self-start md:self-center")}
      >
        <Download aria-hidden />
        Download my data
      </Button>
    </section>
  );
}

function DangerCard({ onDeleted }: { onDeleted: () => void }) {
  const router = useRouter();
  const { deleteAccount } = useAccount();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"expired" | "failed" | null>(null);

  const onOpenChange = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (!next) setProblem(null);
  };

  const confirm = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await deleteAccount();
      onDeleted();
      router.push("/");
    } catch (error) {
      setProblem(isSessionExpired(error) ? "expired" : "failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={cn(cardClass, rowCardClass, "border-destructive/35")}>
      <div className="flex flex-col gap-1">
        <h2 className={cn(titleClass, "text-destructive")}>Delete account</h2>
        <p className={noteClass}>This removes your saved parks, your visits and notes, and your share link for good.</p>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn(buttonClass, "self-start md:self-center border-destructive/40 text-destructive hover:bg-destructive/10")}
      >
        Delete account
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Delete account?"
        description="This permanently removes your account, your saved parks, visits and notes, and turns off your share link. It can’t be undone."
      >
        {problem === "expired" && (
          <div className="flex flex-col gap-2">
            <p role="alert" className="text-sm font-semibold">
              Sign in again to delete your account
            </p>
            <p className={noteClass}>For your safety, deleting needs a recent sign-in.</p>
            <SignInButton callbackURL="/account" />
          </div>
        )}
        {problem === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            Couldn’t delete your account. Try again.
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          {problem !== "expired" && (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={confirm}
              className={cn(buttonClass, "sm:flex-1")}
            >
              Delete account
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className={cn(buttonClass, "sm:flex-1")}
          >
            Cancel
          </Button>
        </div>
      </ConfirmDialog>
    </section>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-4 px-4 pt-[18px] pb-10 md:gap-6 md:px-6 md:pt-10 md:pb-16")}>
      {children}
    </div>
  );
}

/** The account page: who is signed in, their collection at a glance, a download of it, and deletion. Sharing lives on /share. */
export function AccountView() {
  const { status, user } = useAccount();
  // Set once the account is deleted, so the guest page never shows on the way Home.
  const [deleted, setDeleted] = useState(false);

  if (status === "loading" || deleted) {
    // Quiet placeholder: never the guest page for someone who is about to be signed in.
    return (
      <Frame>
        <div aria-hidden className="h-9 w-40 animate-pulse rounded-lg bg-muted" />
        <div aria-hidden className="grid gap-4 md:grid-cols-2 md:gap-6">
          <div className="h-60 animate-pulse rounded-2xl bg-muted/60" />
          <div className="h-60 animate-pulse rounded-2xl bg-muted/60" />
        </div>
      </Frame>
    );
  }

  if (status !== "signed-in" || !user) {
    return (
      <Frame>
        <section className={cn(cardClass, "items-start")}>
          <h1 className="font-display text-[26px] leading-tight font-semibold">Sign in to see your account</h1>
          <p className={noteClass}>Your collection is saved to your account once you’re signed in.</p>
          <SignInButton callbackURL="/account" className="sm:w-auto" />
        </section>
      </Frame>
    );
  }

  return (
    <Frame>
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Account</h1>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <PersonCard user={user} />
        <CollectionCard />
      </div>
      <DataCard />
      <DangerCard onDeleted={() => setDeleted(true)} />
      <Link
        href="/privacy"
        className="inline-flex min-h-11 items-center self-start text-sm text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Privacy
      </Link>
    </Frame>
  );
}
