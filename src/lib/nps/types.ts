export type NpsWeekHours = Record<
  "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday",
  string
>;
export type NpsHoursException = { name: string; startDate: string; endDate: string; hours: NpsWeekHours | null };
export type NpsHours = {
  name: string;
  description: string;
  standardHours: NpsWeekHours | null;
  exceptions: NpsHoursException[];
};
export type NpsPass = { cost: string; title: string; description: string };
export type NpsAddress = {
  type: string;
  line1: string;
  line2: string;
  line3: string;
  city: string;
  stateCode: string;
  postalCode: string;
};
export type NpsContacts = {
  phones: { type: string; number: string; extension: string }[];
  emails: string[];
};

export type NpsParkDetails = {
  fullName: string;
  description: string;
  url: string;
  images: { url: string; altText: string; title: string; credit: string; caption: string }[];
  weatherInfo: string;
  entrancePasses: NpsPass[];
  contacts: NpsContacts;
  addresses: NpsAddress[];
  operatingHours: NpsHours[];
  entranceFees: { cost: string; title: string; description: string }[];
  activities: string[];
};

export type NpsAlert = {
  id: string;
  title: string;
  description: string;
  category: string;
  url: string;
};

export type NpsVideo = {
  id: string;
  title: string;
  description: string;
  credit: string;
  durationMs: number;
  src: string;
  poster: string | null;
  captionsVtt: string | null;
  permalink: string;
};
