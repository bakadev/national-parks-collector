import Link from "next/link";

/** Shared 404 content: unknown park slugs and any other unknown route. */
export function ParkNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center md:py-24">
      <p className="text-[13px] font-semibold tracking-[0.12em] text-accent-text uppercase">404</p>
      <h1 className="font-display text-[36px] leading-[1.05] font-semibold md:text-[52px]">Park not found</h1>
      <p className="max-w-[46ch] text-[15px] leading-relaxed text-muted-foreground md:text-base">
        That page isn&rsquo;t one of the 63 national parks. Check the spelling, or find the park on the map.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-[22px] text-base font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Back to the map
      </Link>
    </div>
  );
}
