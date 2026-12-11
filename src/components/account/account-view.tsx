"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { useAccount, type AccountUser } from "@/components/session-collection-provider";
import { liveSharePath, useCopyLink, useLiveShare } from "@/components/share/use-live-share";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SHARE_NAME_MAX } from "@/lib/share";
import { cn } from "@/lib/utils";

const NAME_ERROR = "Enter a name (up to 40 characters)";
const cardClass = "flex flex-col gap-3.5 rounded-2xl border border-border bg-(--park-surface) p-5";
const noteClass = "text-sm text-muted-foreground";
const buttonClass = "h-11 shrink-0 rounded-full px-4 font-semibold";

/** The same rule as the server's `cleanDisplayName`: trimmed, 1 to 40 characters. */
function cleanName(value: string): string | null {
  const name = value.trim();
  return name === "" || [...name].length > SHARE_NAME_MAX ? null : name;
}

/** Better Auth asks for a fresh sign-in before deleting (code SESSION_EXPIRED). */
function isSessionExpired(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === "SESSION_EXPIRED" || (typeof message === "string" && /session expired/i.test(message));
}

function Card({ title, children, danger }: { title: string; children: ReactNode; danger?: boolean }) {
  return (
    <section className={cn(cardClass, danger && "border-destructive/35")}>
      <h2 className={cn("font-display text-xl font-semibold", danger && "text-destructive")}>{title}</h2>
      {children}
    </section>
  );
}

function ProfileCard({ user }: { user: AccountUser }) {
  const { refreshUser } = useAccount();
  const [value, setValue] = useState(user.name);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const fieldId = useId();
  const errorId = useId();

  const unchanged = value.trim() === user.name.trim();

  const onChange = (next: string) => {
    setValue(next);
    setError(null);
    setSaved(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const name = cleanName(value);
    if (!name) {
      setError(NAME_ERROR);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error(`profile ${res.status}`);
      setValue(name);
      await refreshUser();
      setSaved(true);
    } catch {
      setError("Couldn’t save your name. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Profile">
      <form onSubmit={save} noValidate className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={fieldId} className="text-[13px] font-semibold">
            Display name
          </label>
          <Input
            id={fieldId}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="name"
            aria-invalid={error === NAME_ERROR || undefined}
            aria-describedby={error ? errorId : undefined}
            className="h-11"
          />
          <p className={noteClass}>Shown on your shared collection.</p>
          {error && (
            <p id={errorId} className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={unchanged || busy} className={buttonClass}>
            Save
          </Button>
          <p aria-live="polite" className="text-sm font-semibold text-primary">
            {saved ? "Saved" : ""}
          </p>
        </div>
      </form>
    </Card>
  );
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

function SharingCard() {
  const { share, failed, busy, retry, setEnabled, reset } = useLiveShare();
  const [confirming, setConfirming] = useState(false);
  const linkId = useId();
  const switchId = useId();
  const url = share ? `${window.location.origin}${liveSharePath(share.code)}` : "";
  const { copied, copy } = useCopyLink(url, linkId);

  return (
    <Card title="Sharing">
      {failed ? (
        <>
          <p role="alert" className="text-sm text-destructive">
            Couldn’t load your link.
          </p>
          <Button type="button" variant="outline" onClick={retry} className={cn(buttonClass, "self-start")}>
            Try again
          </Button>
        </>
      ) : !share ? (
        <p className={noteClass}>Loading your link…</p>
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <label htmlFor={switchId} className="text-[15px] font-semibold">
              Share my collection
            </label>
            <Switch
              id={switchId}
              checked={share.enabled}
              disabled={busy}
              onCheckedChange={setEnabled}
              className="after:-inset-y-3.5"
            />
          </div>
          {share.enabled && (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={linkId} className="text-[13px] font-semibold">
                  Link
                </label>
                <Input
                  id={linkId}
                  readOnly
                  value={url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-11 text-muted-foreground"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={copy} className={buttonClass}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirming(true)} className={buttonClass}>
                  Reset link
                </Button>
              </div>
            </>
          )}
          <p className={noteClass}>Anyone with the link can see your parks.</p>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Reset link?"
        description="Your old link will stop working. Anyone who has it won’t be able to see your parks, and you’ll get a new link to share."
      >
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            type="button"
            onClick={() => {
              setConfirming(false);
              reset();
            }}
            className={cn(buttonClass, "sm:flex-1")}
          >
            Reset link
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirming(false)}
            className={cn(buttonClass, "sm:flex-1")}
          >
            Cancel
          </Button>
        </div>
      </ConfirmDialog>
    </Card>
  );
}

function GoogleCard({ user }: { user: AccountUser }) {
  const router = useRouter();
  const { signOut } = useAccount();
  return (
    <Card title="Signed in with Google">
      <p className="text-[15px] font-semibold break-all">{user.email}</p>
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          await signOut();
          router.push("/");
        }}
        className={cn(buttonClass, "self-start")}
      >
        Sign out
      </Button>
      <p className={noteClass}>Your parks stay saved to your account.</p>
    </Card>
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
    <Card title="Danger zone" danger>
      <p className={noteClass}>Deleting your account removes your saved parks and your share link for good.</p>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn(buttonClass, "self-start border-destructive/40 text-destructive hover:bg-destructive/10")}
      >
        Delete account
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Delete account?"
        description="This permanently removes your account and your saved parks, and turns off your share link. It can’t be undone."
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
    </Card>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 pt-[18px] pb-10 md:pt-10 md:pb-16">
      {children}
    </div>
  );
}

/** The account page: profile, sharing, Google sign-in and deletion, for a signed-in user. */
export function AccountView() {
  const { status, user } = useAccount();
  // Set once the account is deleted, so the guest page never shows on the way Home.
  const [deleted, setDeleted] = useState(false);

  if (status === "loading" || deleted) {
    // Quiet placeholder: never the guest page for someone who is about to be signed in.
    return (
      <Frame>
        <div aria-hidden className="h-9 w-40 animate-pulse rounded-lg bg-muted" />
        <div aria-hidden className="h-44 animate-pulse rounded-2xl bg-muted/60" />
        <div aria-hidden className="h-44 animate-pulse rounded-2xl bg-muted/60" />
      </Frame>
    );
  }

  if (status !== "signed-in" || !user) {
    return (
      <Frame>
        <section className={cn(cardClass, "items-start")}>
          <h1 className="font-display text-[26px] leading-tight font-semibold">Sign in to see your account</h1>
          <p className={noteClass}>Your name, your share link and your saved parks live here once you’re signed in.</p>
          <SignInButton callbackURL="/account" className="sm:w-auto" />
        </section>
      </Frame>
    );
  }

  return (
    <Frame>
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Account</h1>
      <ProfileCard user={user} />
      <SharingCard />
      <GoogleCard user={user} />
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
