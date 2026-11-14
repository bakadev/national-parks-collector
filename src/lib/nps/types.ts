export type NpsParkDetails = {
  fullName: string;
  description: string;
  url: string;
  images: { url: string; altText: string; title: string; credit: string }[];
  operatingHours: { name: string; description: string }[];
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
