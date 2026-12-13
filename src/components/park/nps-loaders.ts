import "server-only";
import { cache } from "react";
import { getParkAlerts, getParkDetails, getParkVideos } from "@/lib/nps/client";

// One NPS call per park code per render, shared by the header links and the live sections.
export const loadParkDetails = cache((code: string) => getParkDetails(code));
export const loadParkAlerts = cache((code: string) => getParkAlerts(code));
export const loadParkVideos = cache((code: string) => getParkVideos(code));
