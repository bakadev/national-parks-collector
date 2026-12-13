import { Mail, MapPin, Phone, type LucideIcon } from "lucide-react";
import { formatDateRange, summarizeWeek, upcomingExceptions } from "@/lib/nps/hours";
import type { NpsAddress, NpsParkDetails, NpsPass } from "@/lib/nps/types";
import { h2Class, labelClass } from "./shared";

const MAX_ACTIVITIES = 8;

type HoursSet = { name: string; summary: string; exceptions: string[] };
type ContactRow = { icon: LucideIcon; kind: string; text: string; href: string; external: boolean };

export type VisitContent = {
  hours: HoursSet[];
  fee: string | null;
  passes: string[];
  activities: string[];
  contacts: ContactRow[];
};

/** "Open 24 hours" or a compact week, else the free-text description; plus upcoming exceptions. */
function hoursSets(details: NpsParkDetails, today: string): HoursSet[] {
  return details.operatingHours
    .map((set) => ({
      name: set.name.trim(),
      summary: summarizeWeek(set.standardHours) ?? set.description.trim(),
      exceptions: upcomingExceptions(set.exceptions, today).map((e) =>
        [e.name.trim(), formatDateRange(e.startDate, e.endDate), summarizeWeek(e.hours)].filter(Boolean).join(" · "),
      ),
    }))
    .filter((set) => set.summary || set.exceptions.length > 0);
}

/** "70.00" → "$70", "12.50" → "$12.50"; anything else as given. */
function dollars(cost: string): string {
  const c = cost.trim();
  if (!c) return "";
  if (!/^\d+(\.\d+)?$/.test(c)) return c;
  const n = Number(c);
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

/** "{title} · $70" (NPS titles already say what the pass is); "Annual pass · $70" when untitled. */
function passLine(pass: NpsPass): string | null {
  const cost = dollars(pass.cost);
  const title = pass.title.trim();
  if (!cost && !title) return null;
  return [title || "Annual pass", cost].filter(Boolean).join(" · ");
}

/** US 10-digit numbers as "(209) 372-0200", whatever NPS's format ("209/372-0200", "9064820984"); others as given. */
function phoneText(number: string): string {
  const d = number.replace(/\D/g, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : number.trim();
}

function addressLine(a: NpsAddress): string {
  const region = [a.stateCode.trim(), a.postalCode.trim()].filter(Boolean).join(" ");
  return [a.line1.trim(), a.city.trim(), region].filter(Boolean).join(", ");
}

function contactRows(details: NpsParkDetails): ContactRow[] {
  const rows: ContactRow[] = [];
  const phones = details.contacts.phones.filter((p) => /\d/.test(p.number));
  const phone = phones.find((p) => p.type.toLowerCase() === "voice") ?? phones[0];
  if (phone) {
    const ext = phone.extension.trim();
    rows.push({
      icon: Phone,
      kind: "Phone",
      text: ext ? `${phoneText(phone.number)} ext. ${ext}` : phoneText(phone.number),
      href: `tel:${phone.number.replace(/\D/g, "")}`,
      external: false,
    });
  }
  const email = details.contacts.emails.map((e) => e.trim()).find((e) => e.includes("@"));
  if (email) rows.push({ icon: Mail, kind: "Email", text: email, href: `mailto:${email}`, external: false });
  const withText = details.addresses.filter((a) => a.line1.trim() || a.city.trim());
  const address = withText.find((a) => a.type.toLowerCase() === "physical") ?? withText[0];
  if (address) {
    const text = addressLine(address);
    rows.push({
      icon: MapPin,
      kind: "Address",
      text,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`,
      external: true,
    });
  }
  return rows;
}

/** What Plan your visit would show, or null when every block is empty. `today` is YYYY-MM-DD. */
export function visitContent(details: NpsParkDetails, today: string): VisitContent | null {
  const fee = details.entranceFees.find((f) => f.cost.trim() || f.title.trim());
  const content: VisitContent = {
    hours: hoursSets(details, today),
    fee: fee ? [dollars(fee.cost), fee.title.trim()].filter(Boolean).join(" · ") : null,
    passes: details.entrancePasses.map(passLine).filter((p): p is string => p !== null),
    activities: details.activities.slice(0, MAX_ACTIVITIES),
    contacts: contactRows(details),
  };
  const empty =
    content.hours.length === 0 &&
    !content.fee &&
    content.passes.length === 0 &&
    content.activities.length === 0 &&
    content.contacts.length === 0;
  return empty ? null : content;
}

export function PlanYourVisitSection({ content }: { content: VisitContent }) {
  const { hours, fee, passes, activities, contacts } = content;
  return (
    <aside
      aria-labelledby="park-visit"
      className="flex min-w-0 flex-col gap-2.5 md:max-w-[420px] md:gap-3.5"
    >
      <h2 id="park-visit" className={h2Class}>
        Plan your visit
      </h2>
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-(--park-surface) p-5">
        {hours.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className={labelClass}>Hours</h3>
            <ul className="flex flex-col gap-2.5">
              {hours.map((set, i) => (
                <li key={`${set.name}-${i}`} className="flex flex-col gap-0.5">
                  {hours.length > 1 && set.name && <p className="text-[13px] font-semibold">{set.name}</p>}
                  {set.summary && <p className="text-[15px] leading-normal whitespace-pre-line">{set.summary}</p>}
                  {set.exceptions.length > 0 && (
                    <ul className="mt-0.5 flex flex-col gap-0.5">
                      {set.exceptions.map((line, j) => (
                        <li key={j} className="text-[13px] leading-snug text-muted-foreground">
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {(fee || passes.length > 0) && (
          <div className="flex flex-col gap-1">
            <h3 className={labelClass}>Entrance fee</h3>
            {fee && <p className="text-[15px] leading-normal">{fee}</p>}
            {passes.map((line, i) => (
              <p key={i} className="text-[13px] leading-snug text-muted-foreground">
                {line}
              </p>
            ))}
          </div>
        )}
        {activities.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className={labelClass}>Activities</h3>
            <ul className="flex flex-wrap gap-1.5">
              {activities.map((a) => (
                <li key={a} className="rounded-full bg-(--park-chip) px-2.5 py-1.5 text-[13px] leading-none">
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}
        {contacts.length > 0 && (
          <div className="flex flex-col">
            <h3 className={labelClass}>Contact</h3>
            <ul className="mt-1 flex flex-col divide-y divide-(--park-stat-divider)">
              {contacts.map((row) => (
                <li key={row.kind}>
                  <ContactLink row={row} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}

/** A DoorDash-style store-info row: leading icon, the value, a trailing arrow. */
function ContactLink({ row }: { row: ContactRow }) {
  const Icon = row.icon;
  return (
    <a
      href={row.href}
      aria-label={`${row.kind}: ${row.text}`}
      {...(row.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="group -mx-1 flex min-h-11 items-center gap-3 rounded-md px-1 py-2.5 text-[15px] leading-snug outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Icon aria-hidden className="size-[18px] shrink-0 text-primary" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 break-words group-hover:text-primary">{row.text}</span>
      <span aria-hidden className="shrink-0 text-muted-foreground group-hover:text-primary">
        {row.external ? "↗" : "→"}
      </span>
    </a>
  );
}
