import type { NpsParkDetails } from "@/lib/nps/types";
import { isNpsUrl } from "../park-links";
import { AboutPhotos } from "../photo-viewer";
import { bodyClass, h2Class, linkClass, paragraphs } from "./shared";

/** `images` is every nps.gov image: About shows the first 3, the viewer browses them all. */
export type AboutContent = { text: string[]; images: NpsParkDetails["images"] };

/** What About would show, or null when it has nothing. */
export function aboutContent(details: NpsParkDetails): AboutContent | null {
  const text = paragraphs(details.description);
  const images = details.images.filter((img) => isNpsUrl(img.url));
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
      <AboutPhotos images={content.images} parkName={parkName} />
      <a href={moreHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
        More photos and videos on NPS ↗
      </a>
    </section>
  );
}
