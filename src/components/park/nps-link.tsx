"use client";

import { Suspense, use, type ComponentProps } from "react";

type NpsLinkProps = Omit<ComponentProps<"a">, "href" | "target" | "rel"> & {
  /** Used straight away, and kept if `href` never resolves to something better. */
  fallback: string;
  /** The NPS details URL, resolved on the server. */
  href?: Promise<string>;
};

/** A new-tab link to nps.gov that renders at once with the park-code URL, then the API's URL. */
export function NpsLink({ fallback, href, ...props }: NpsLinkProps) {
  const plain = <a href={fallback} target="_blank" rel="noopener noreferrer" {...props} />;
  if (!href) return plain;
  return (
    <Suspense fallback={plain}>
      <Resolved href={href} {...props} />
    </Suspense>
  );
}

function Resolved({ href, ...props }: Omit<NpsLinkProps, "fallback"> & { href: Promise<string> }) {
  return <a href={use(href)} target="_blank" rel="noopener noreferrer" {...props} />;
}
