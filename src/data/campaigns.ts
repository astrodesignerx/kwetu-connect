export type Campaign = {
  slug: string;
  title: string;
  client: string;
  category: string;
  tier: "Basic" | "Standard" | "Premium" | "Platinum";
  term: string;
  cover: string;
  video?: string;
  // Full-resolution copy used by the /campaigns theater and fullscreen
  // player. The 360p `video` stays as the lightweight preview for the
  // home marquee and filmstrip.
  videoHd?: string;
  description: string;
};

// Add new campaigns as new records here. The home "Recently on screen" row
// and the /campaigns page both read from this list.
export const campaigns: Campaign[] = [
  {
    slug: "elements-staffing",
    title: "Elements Staffing",
    client: "Elements Staffing & Nursingly",
    category: "Healthcare",
    tier: "Premium",
    term: "Recently on screen",
    cover: "/images/campaigns/elements-staffing.webp",
    video: "/videos/recent/elements-staffing.mp4",
    videoHd: "/videos/theater/elements-staffing.mp4",
    description:
      "Healthcare staffing campaign for Elements Staffing & Nursingly, running on the Kisumu Ndogo Road DOOH screen.",
  },
  {
    slug: "eagle-creek",
    title: "Eagle Creek",
    client: "Eagle Creek Kenya Limited",
    category: "Real Estate",
    tier: "Premium",
    term: "Recently on screen",
    cover: "/images/campaigns/eagle-creek.webp",
    video: "/videos/recent/eagle-creek.mp4",
    videoHd: "/videos/theater/eagle-creek.mp4",
    description:
      "Real estate campaign for Eagle Creek Kenya Limited, full-screen motion creative on our Eldoret DOOH display.",
  },
  {
    slug: "lacata-dairies",
    title: "Lacata Dairies",
    client: "Lacata Dairies",
    category: "FMCG",
    tier: "Premium",
    term: "Recently on screen",
    cover: "/images/campaigns/lacata-dairies.webp",
    video: "/videos/recent/lacata-dairies.mp4",
    videoHd: "/videos/theater/lacata-dairies.mp4",
    description:
      "FMCG campaign for Lacata Dairies, dairy brand motion spot running in our Eldoret DOOH loop.",
  },
];
