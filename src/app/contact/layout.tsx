import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Us | Advertise or Partner on Our Eldoret DOOH Screen",
  description:
    "Request a DOOH advertising rate card or explore a pDOOH and media partnership in Eldoret, Kenya. Call +254 729 911 021, email info@kwetuconnectads.co.ke, or send your brief.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
