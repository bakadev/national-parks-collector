"use client";

import { useState } from "react";

/** The Google photo, or the name's first letter when there is none or it won't load. Fills its parent. */
export function UserPhoto({ name, image }: { name: string; image: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (image && broken !== image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote Google photo, tiny
      <img
        src={image}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(image)}
        className="size-full object-cover"
      />
    );
  }
  return <span aria-hidden>{name.trim().charAt(0).toUpperCase() || "?"}</span>;
}
