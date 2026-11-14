import type { Metadata } from "next";
import { ParkNotFound } from "@/components/park/park-not-found";

export const metadata: Metadata = { title: "Park not found" };

// With `dynamicParams = false`, unknown /parks/* slugs land here rather than in
// parks/[slug]/not-found.tsx, so both render the same content.
export default function NotFound() {
  return <ParkNotFound />;
}
