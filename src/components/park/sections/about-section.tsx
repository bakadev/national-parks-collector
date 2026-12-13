import Image from "next/image";
import type { NpsParkDetails } from "@/lib/nps/types";
import { isNpsUrl } from "../park-links";
import { bodyClass, h2Class, linkClass, paragraphs } from "./shared";

const MAX_IMAGES = 3;

export type AboutContent = { text: string[]; images: NpsParkDetails["images"] };

/** What About would show, or null when it has nothing. */
export function aboutContent(details: NpsParkDetails): AboutContent | null {
  const text = paragraphs(details.description);
  const images = details.images.filter((img) => isNpsUrl(img.url)).slice(0, MAX_IMAGES);
  return text.length > 0 || images.length > 0 ? { text, images } : null;
}

export function AboutSection({
  content,
  parkName,
  moreHref,
}: {
  content: AboutContent;
  parkName: string;
  moreHref: string;
}) {
  return (
    <section aria-labelledby="park-about" className="flex min-w-0 flex-col gap-2.5 md:gap-3.5">
      <h2 id="park-about" className={h2Class}>
        About
      </h2>
      {content.text.map((p, i) => (
        <p key={i} className={bodyClass}>
          {p}
        </p>
      ))}
      {content.images.length > 0 && (
        <ul className="mt-1 grid grid-cols-3 gap-2 md:gap-4">
          {content.images.map((img, i) => {
            const caption = img.caption.trim();
            const showCaption = caption !== "" && caption !== img.title.trim();
            return (
              <li key={`${img.url}-${i}`} className="min-w-0">
                <figure className="flex min-w-0 flex-col gap-1.5">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted md:rounded-[14px]">
                    <Image
                      src={img.url}
                      alt={img.altText || img.title || parkName}
                      fill
                      sizes="(min-width: 1120px) 360px, 33vw"
                      className="object-cover"
                    />
                  </div>
                  {(showCaption || img.credit) && (
                    <figcaption className="flex min-w-0 flex-col gap-0.5">
                      {showCaption && (
                        <span className="line-clamp-3 text-xs leading-snug text-(--park-body) md:text-[13px]" title={caption}>
                          {caption}
                        </span>
                      )}
                      {img.credit && (
                        <span className="truncate text-xs text-muted-foreground" title={img.credit}>
                          {img.credit}
                        </span>
                      )}
                    </figcaption>
                  )}
                </figure>
              </li>
            );
          })}
        </ul>
      )}
      <a href={moreHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
        More photos and videos on NPS ↗
      </a>
    </section>
  );
}
