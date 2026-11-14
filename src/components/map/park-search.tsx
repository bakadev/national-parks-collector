"use client";

import { Command as CommandPrimitive } from "cmdk";
import { SearchIcon } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useCollection } from "@/lib/collection/context";
import { Patch } from "@/components/patch";
import { CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { PARKS, type Park } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { cn } from "@/lib/utils";

/** Lower-case, strip diacritics, ʻokina and punctuation: "Wrangell–St. Elias" → "wrangell st elias". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ʻ'’`]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const stateNames = (park: Park) => park.states.map((s) => STATE_NAMES[s] ?? s);

const INDEX = PARKS.map((park) => ({
  park,
  name: normalize(park.name),
  // Space-led, so each query word must start a word: "ut" finds Utah, not "Mount".
  words: ` ${normalize([park.name, ...stateNames(park), ...park.states].join(" "))}`,
}));

/** Words every park shares, so "zion national park" still finds Zion. */
const STOPWORDS = new Set(["national", "park", "parks"]);

/**
 * Parks where every query word starts a word of the name, state names or state codes.
 * "national", "park" and "parks" are ignored; a query of only those words lists every park.
 */
export function searchParks(query: string): Park[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const terms = words.filter((w) => !STOPWORDS.has(w));
  if (terms.length === 0) return INDEX.map(({ park }) => park).sort((a, b) => a.name.localeCompare(b.name));
  return INDEX.filter(({ words }) => terms.every((t) => words.includes(` ${t}`)))
    .sort((a, b) => {
      const an = ` ${a.name}`.includes(` ${terms[0]}`) ? 0 : 1;
      const bn = ` ${b.name}`.includes(` ${terms[0]}`) ? 0 : 1;
      return an - bn || a.name.localeCompare(b.name);
    })
    .map(({ park }) => park);
}

type ParkSearchProps = {
  onPick: (slug: string) => void;
  className?: string;
};

/** "Find a park by name or state": a pill input with a dropdown of matching parks. */
export function ParkSearch({ onPick, className }: ParkSearchProps) {
  const { collected } = useCollection();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => searchParks(query), [query]);
  const open = focused && query.trim().length > 0;

  const pick = (slug: string) => {
    setQuery("");
    // Keep focus on the input, so it is where focus returns when the park card closes.
    inputRef.current?.focus();
    onPick(slug);
  };

  return (
    <CommandPrimitive
      shouldFilter={false}
      label="Find a park"
      className={cn("relative w-full", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && query) {
          e.preventDefault();
          setQuery("");
        }
      }}
    >
      <label className="flex min-h-[46px] items-center gap-2.5 rounded-full border border-(--map-search-border) bg-(--map-search) px-4 text-muted-foreground transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
        <SearchIcon aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />
        <CommandPrimitive.Input
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Find a park by name or state"
          aria-label="Find a park"
          aria-controls={open ? listId : undefined}
          aria-expanded={open}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      {open && (
        <CommandList
          id={listId}
          // Keep focus in the input while clicking a result.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(22rem,60vh)] rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-(--shadow-map-menu)"
        >
          <CommandEmpty className="px-3 py-5 text-center text-sm text-muted-foreground">
            No parks match “{query.trim()}”
          </CommandEmpty>
          {results.map((park) => (
            <CommandItem
              key={park.slug}
              value={park.slug}
              onSelect={() => pick(park.slug)}
              className="gap-3 rounded-xl px-2 py-1.5 data-selected:bg-accent"
            >
              <span aria-hidden className="relative block h-[39px] w-8 shrink-0 overflow-visible">
                <Patch
                  slug={park.slug}
                  name={park.name}
                  collected={collected.has(park.slug)}
                  size="sm"
                  className="origin-top-left scale-50"
                />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground">{park.name}</span>
                <span className="truncate text-xs text-muted-foreground">{stateNames(park).join(", ")}</span>
              </span>
            </CommandItem>
          ))}
        </CommandList>
      )}
    </CommandPrimitive>
  );
}
