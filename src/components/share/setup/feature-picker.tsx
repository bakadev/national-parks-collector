"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { MilestoneBadge } from "@/components/milestone-badge";
import { Patch } from "@/components/patch";
import { STATE_NAMES } from "@/data/states";
import type { CollectionData } from "@/lib/collection/types";
import { MILESTONES, milestoneProgress } from "@/lib/milestones";
import { getPark } from "@/lib/parks";
import { featureParam, parseFeature, type Feature } from "@/lib/share-card";
import type { ShareOptions } from "@/lib/share-options";
import { stateFills } from "@/lib/state-fills";
import { Segmented } from "./segmented";
import { StateArt } from "./state-art";

type Kind = Feature["kind"];

const NOTHING_YET: Partial<Record<Kind, string>> = {
  badge: "Earn a badge to show it off",
  state: "Finish a state to show it off",
};
const STRIP_LABEL: Partial<Record<Kind, string>> = {
  park: "Park to show off",
  badge: "Badge to show off",
  state: "State to show off",
};

/** Everything, or one thing this person has collected, earned or finished. */
export function FeaturePicker({
  data,
  options,
  feature,
  onChange,
}: {
  data: CollectionData;
  options: ShareOptions;
  feature: Feature;
  onChange(feature: Feature): void;
}) {
  const reasonId = useId();
  const byKind: Record<Kind, Feature[]> = useMemo(
    () => ({
      all: [{ kind: "all" }],
      park: options.parks.map((slug) => ({ kind: "park", slug })),
      badge: options.badges.map((id) => ({ kind: "badge", id })),
      state: options.states.map((code) => ({ kind: "state", code })),
    }),
    [options],
  );
  // The last pick of each kind, so going back to a kind goes back to it.
  const [picks, setPicks] = useState<Partial<Record<Kind, string>>>({});

  const pick = (next: Feature) => {
    setPicks((p) => ({ ...p, [next.kind]: featureParam(next) ?? undefined }));
    onChange(next);
  };
  const pickKind = (kind: Kind) => {
    setPicks((p) => ({ ...p, [feature.kind]: featureParam(feature) ?? undefined }));
    onChange(byKind[kind].find((f) => featureParam(f) === picks[kind]) ?? byKind[kind][0]);
  };
  const segment = (value: Kind, label: string) => {
    const empty = byKind[value].length === 0;
    return { value, label, disabled: empty, describedBy: empty ? `${reasonId}-${value}` : undefined };
  };
  const empty = (["badge", "state"] as const).filter((kind) => byKind[kind].length === 0);

  return (
    <div className="flex flex-col gap-2.5">
      <Segmented
        label="Show off"
        value={feature.kind}
        onChange={pickKind}
        segments={[segment("all", "Everything"), segment("park", "Park"), segment("badge", "Badge"), segment("state", "State")]}
      />
      {empty.map((kind) => (
        <p key={kind} id={`${reasonId}-${kind}`} className="text-sm text-muted-foreground">
          {NOTHING_YET[kind]}
        </p>
      ))}
      {feature.kind !== "all" && (
        <Strip key={feature.kind} label={STRIP_LABEL[feature.kind]!} features={byKind[feature.kind]} chosen={feature} onChange={pick} data={data} />
      )}
      <p className="text-sm text-muted-foreground">
        Changes the picture and words that go with your link. Friends always open your whole collection, and cards
        you’ve already sent keep their picture.
      </p>
    </div>
  );
}

function Strip({
  label,
  features,
  chosen,
  onChange,
  data,
}: {
  label: string;
  features: Feature[];
  chosen: Feature;
  onChange(feature: Feature): void;
  data: CollectionData;
}) {
  const box = useRef<HTMLDivElement>(null);
  const fills = useMemo(() => stateFills(data), [data]);

  // Coming from a celebration, the chosen one may be far along the strip.
  useEffect(() => {
    const strip = box.current;
    const item = strip?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (strip && item) strip.scrollLeft = item.offsetLeft - (strip.clientWidth - item.offsetWidth) / 2;
  }, []);

  return (
    <RadioGroup
      ref={box}
      aria-label={label}
      value={featureParam(chosen)}
      onValueChange={(value) => onChange(parseFeature(value as string))}
      className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2.5 [scrollbar-width:thin]"
    >
      {features.map((f) => {
        const { name, art } = describe(f, data, fills);
        const value = featureParam(f)!;
        return (
          <Radio.Root
            key={value}
            value={value}
            aria-label={name}
            className="flex min-w-[84px] flex-none cursor-pointer flex-col items-center justify-start gap-1.5 rounded-[14px] border-2 border-transparent p-2 text-center text-[13px] leading-tight font-semibold outline-none select-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-muted"
          >
            <span aria-hidden className="contents">
              {art}
              {f.kind !== "park" && <span className="max-w-[92px]">{name}</span>}
            </span>
          </Radio.Root>
        );
      })}
    </RadioGroup>
  );
}

function describe(
  f: Feature,
  data: CollectionData,
  fills: ReturnType<typeof stateFills>,
): { name: string; art: ReactNode } {
  if (f.kind === "park") {
    const name = getPark(f.slug)?.name ?? f.slug;
    return { name, art: <Patch slug={f.slug} name={name} collected size="sm" /> };
  }
  if (f.kind === "badge") {
    const milestone = MILESTONES.find((m) => m.id === f.id)!;
    return {
      name: milestone.name,
      art: <MilestoneBadge milestone={milestone} progress={milestoneProgress(milestone, data)} size={70} className="mb-1.5" />,
    };
  }
  if (f.kind === "state") return { name: STATE_NAMES[f.code] ?? f.code, art: <StateArt code={f.code} fill={fills[f.code]} size={70} /> };
  return { name: "Everything", art: null };
}
