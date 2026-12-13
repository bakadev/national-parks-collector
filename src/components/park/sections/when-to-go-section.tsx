import { bodyClass, h2Class } from "./shared";

export function WhenToGoSection({ text }: { text: string[] }) {
  return (
    <section aria-labelledby="park-when" className="flex min-w-0 flex-col gap-2.5 md:flex-[2_1_420px] md:gap-3.5">
      <h2 id="park-when" className={h2Class}>
        When to go
      </h2>
      {text.map((p, i) => (
        <p key={i} className={bodyClass}>
          {p}
        </p>
      ))}
    </section>
  );
}
