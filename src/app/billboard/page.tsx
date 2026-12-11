import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import AnimatedSection from "@/components/AnimatedSection";
import AnimatedItem from "@/components/AnimatedItem";
import { ctaHref, ctaLabel } from "@/lib/public-booking";

export const metadata: Metadata = {
  title: "Our DOOH Screen | Kisumu Ndogo Road, Eldoret",
  description:
    "Roadside DOOH display (KCA-ELD-001) on Kisumu Ndogo Road near Langas Junction, Eldoret: 5.12 m x 2.88 m, 768 x 432 px (16:9), P6.667 mm, capturing CBD, airport, and Langas corridor traffic.",
  alternates: { canonical: "/billboard" },
};

const inventorySpecs = [
  { label: "Screen ID", value: "KCA-ELD-001" },
  { label: "Format", value: "Roadside DOOH Display" },
  { label: "Dimensions", value: "5.12 m x 2.88 m (16.8 x 9.4 ft, 14.75 m\u00B2)" },
  { label: "Resolution", value: "768 x 432 px (16:9 native; 1920 x 1080 accepted)" },
  { label: "Pixel Pitch", value: "P6.667 mm outdoor high-brightness" },
  { label: "Orientation", value: "Landscape, silent playback" },
  { label: "Creative Formats", value: "MP4, PNG, JPG (up to 50 MB)" },
  { label: "Spot Durations", value: "5, 10, 15, 20, or 30 seconds" },
  { label: "Operating Hours", value: "Mon-Thu 06:00-22:00, Fri-Sun 06:00-24:00" },
  { label: "Player & CMS", value: "NovaStar TB10plus / VNNOX" },
  { label: "Corridor Traffic", value: "35,000-55,000+ daily pass-by (OTS)" },
  { label: "Reporting", value: "Proof-of-Play & Campaign Delivery Reports" },
];

const corridors = [
  {
    name: "Eldoret CBD Access",
    relevance: "Daily inbound commercial commuters, shoppers, and town-bound traffic.",
    verticals: "Banks, Retail, FMCG",
  },
  {
    name: "Langas Residential Catchment",
    relevance: "High-density neighbourhood traffic with repeated morning and evening passes.",
    verticals: "Telecoms, Supermarkets, Healthcare",
  },
  {
    name: "Kisumu Road Corridor",
    relevance: "Key arterial link between Eldoret urban estates and peri-urban trading centres.",
    verticals: "Automotive, Education, Financial Services",
  },
  {
    name: "Airport-Bound Mobility",
    relevance: "Outbound traffic heading toward Eldoret International Airport and Kapseret.",
    verticals: "Hospitality, Travel, Real Estate",
  },
  {
    name: "North Rift Agri-Business",
    relevance: "Regional trade and farming movement entering Eldoret from surrounding counties.",
    verticals: "Agro-Inputs, Equipment, Cooperatives",
  },
];

const reportingProducts = [
  {
    title: "Proof-of-Play Logs",
    body: "Time-stamped playback verification confirming your scheduled adverts ran on screen.",
  },
  {
    title: "Campaign Delivery Report",
    body: "Scheduled versus delivered plays, campaign dates, spot durations, and share-of-voice summary.",
  },
  {
    title: "Location & Audience Profile",
    body: "Exact GPS coordinates, viewing angles, corridor traffic context, and inventory specifications for media plans.",
  },
];

export default function BillboardPage() {
  return (
    <>
      <section className="relative py-[calc(7rem+30px)] lg:py-[calc(9rem+30px)] bg-ink text-white overflow-hidden">
        <div className="absolute -top-[88px] left-0 right-0 bottom-0 bg-cover bg-center hero-bg" style={{ backgroundImage: "url('/images/billboard-landing.webp')" }} />
        <div className="absolute -top-[88px] left-0 right-0 bottom-0 bg-gradient-to-r from-black/95 via-black/80 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-0">
            <span className="section-label inline-block text-xs font-semibold text-brand-600 uppercase tracking-[0.15em] mb-5">
              DOOH Media Inventory
            </span>
            <h1 className="text-[2rem] xs:text-[2.5rem] sm:text-5xl lg:text-[4.5rem] font-extrabold leading-tight tracking-[-0.02em] mb-6">
              One screen.<br />
              <span className="italic text-brand-500">Strategically</span> placed.
            </h1>
            <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-2xl">
              Positioned in the heart of Eldoret&apos;s busiest corridor,
              capturing traffic inbound to the CBD, outbound to Eldoret
              International Airport, and the Langas residential hub.
            </p>
          </div>
        </div>
      </section>

      <AnimatedSection className="py-20 lg:py-24 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AnimatedItem delay={1} animateClass="animate-fade-up-slow">
            <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              <div className="p-8 lg:p-10 border-b lg:border-b-0 lg:border-r border-gray-200 lg:col-span-5 flex flex-col">
                <span className="section-label inline-block text-xs font-semibold text-brand-700 uppercase tracking-[0.15em] mb-5">
                  Live Unit - KCA-ELD-001
                </span>
                <h2 className="text-3xl sm:text-4xl lg:text-[3.25rem] font-bold leading-tight tracking-[-0.02em] text-black mb-6">
                  DOOH screen
                  <br />
                  specifications.
                </h2>
                <p className="text-sm text-gray-600 leading-relaxed mb-6 max-w-md">
                  5.12 m x 2.88 m (14.75 m&sup2;) of 16:9 outdoor DOOH display,
                  visible from over 200 metres. Mounted above road level for
                  unobstructed sightlines across multi-lane traffic and
                  pedestrian walkways.
                </p>
                <p className="text-xs text-gray-500 leading-relaxed mb-8 max-w-md">
                  Built for direct brand campaigns, agency outdoor media plans,
                  and programmatic DOOH (pDOOH) supply partnerships. Traffic
                  estimates reflect corridor pass-by volume (Opportunities to
                  See); delivery is verified via Proof-of-Play logs.
                </p>
                <div className="flex flex-wrap gap-3 mt-auto">
                  <Link
                    href="/contact"
                    className="group btn-sweep inline-flex items-center gap-2 px-6 py-3 rounded-full bg-brand-500 text-black text-sm font-semibold transition-all duration-200 no-underline"
                  >
                    Request Rate Card
                    <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform duration-200" />
                  </Link>
                  <Link
                    href="/contact?type=partner"
                    className="btn-outline inline-flex items-center gap-2 px-6 py-3 rounded-full border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-100 no-underline"
                  >
                    Media &amp; pDOOH Enquiry
                  </Link>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:col-span-7 divide-x divide-y divide-gray-200">
                {inventorySpecs.map((spec) => (
                  <div key={spec.label} className="mission-vision-card relative p-5 flex flex-col justify-center min-h-[100px]">
                    <div className="relative z-10">
                      <span className="block text-[0.6875rem] font-bold text-brand-700 uppercase tracking-wider mb-1.5">
                        {spec.label}
                      </span>
                      <span className="block text-xs sm:text-sm font-semibold font-sans text-black leading-snug">
                        {spec.value}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </AnimatedItem>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            {reportingProducts.map((item, i) => (
              <AnimatedItem key={item.title} delay={Math.min(i + 1, 3)}>
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 h-full flex flex-col">
                  <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-brand-700 mb-2">
                    Measurement &amp; Accountability
                  </span>
                  <h3 className="text-lg font-bold text-black mb-2">{item.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{item.body}</p>
                </div>
              </AnimatedItem>
            ))}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="py-20 lg:py-24 bg-gradient-gold">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AnimatedItem delay={1}>
            <div className="mb-12 max-w-3xl">
              <span className="section-label inline-block text-xs font-semibold text-brand-900 uppercase tracking-[0.15em] mb-3">
                Location &amp; Audience Intelligence
              </span>
              <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold leading-tight tracking-[-0.02em] text-black">
                Advertising in Eldoret: Access the North Rift Market
              </h2>
              <p className="text-sm text-black/75 leading-relaxed mt-4">
                0.4813&deg; N, 35.2649&deg; E, Kisumu Ndogo Road, Eldoret Town.{" "}
                <span className="text-black font-semibold">Near Langas Junction.</span>
              </p>
            </div>
          </AnimatedItem>
          <AnimatedItem delay={2}>
            <div className="relative rounded-2xl overflow-hidden border border-black/10">
              <iframe
                title="DOOH Screen Location Map"
                width="100%"
                height="300"
                className="sm:h-[450px]"
                style={{ border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src="https://maps.google.com/maps?q=0.4813143,35.2649463&z=16&output=embed"
                allowFullScreen
              />
              <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-xl p-4 border border-gray-200 max-w-[230px] shadow-sm">
                <span className="text-sm font-bold font-display text-black block mb-0.5">
                  Kisumu Ndogo Road
                </span>
                <span className="text-xs text-gray-500">
                  Near Langas Junction, Eldoret (KCA-ELD-001)
                </span>
              </div>
            </div>
          </AnimatedItem>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {corridors.map((corridor, i) => (
              <AnimatedItem key={corridor.name} delay={Math.min(i + 1, 5)}>
                <div className="rounded-xl border border-black/10 bg-white/70 backdrop-blur-sm p-5 h-full flex flex-col">
                  <h3 className="text-sm font-bold text-black mb-2">{corridor.name}</h3>
                  <p className="text-xs text-black/75 leading-relaxed mb-3 flex-1">
                    {corridor.relevance}
                  </p>
                  <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-brand-900">
                    {corridor.verticals}
                  </span>
                </div>
              </AnimatedItem>
            ))}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="relative py-20 lg:py-24 bg-ink text-white overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AnimatedItem delay={1}>
            <div className="mb-12">
              <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold leading-tight tracking-[-0.02em] text-white mb-4">
                Your campaign,
                <br />
                live on screen
              </h2>
              <p className="text-sm text-gray-400 leading-relaxed max-w-lg">
                Real client campaigns shown on our Kisumu Ndogo Road DOOH display,
                day and night.
              </p>
            </div>
          </AnimatedItem>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              {
                image: "/images/daytime-billboard.webp",
                badge: "Lacata Dairies",
                title: "Daytime / inbound CBD",
              },
              {
                image: "/images/evening-billboard.webp",
                badge: "Eagle Creek Kenya",
                title: "Evening / outbound airport",
              },
            ].map((item, i) => (
              <AnimatedItem key={item.title} delay={Math.min(i + 2, 5)}>
                <div className="relative rounded-2xl overflow-hidden min-h-[240px] md:h-80 group">
                  <Image
                    src={item.image}
                    alt={`DOOH screen campaign preview (${item.badge}): ${item.title}`}
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover object-top transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                  <div className="absolute inset-0 flex flex-col justify-between p-6">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded text-[0.6875rem] font-semibold text-brand-500 uppercase tracking-wider bg-ink/50 backdrop-blur-sm">
                        {item.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold font-display text-white mb-1">
                        {item.title}
                      </h3>
                    </div>
                  </div>
                </div>
              </AnimatedItem>
            ))}
          </div>
          <div className="mt-20 lg:mt-24 text-center">
            <AnimatedItem delay={1}>
              <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold leading-tight tracking-[-0.02em] text-white mb-12">
                Put your brand here
              </h2>
            </AnimatedItem>
            <AnimatedItem delay={2}>
              <div className="flex flex-wrap justify-center gap-4">
                <Link
                  href={ctaHref()}
                  className="group btn-sweep inline-flex items-center justify-center px-6 py-3 rounded-full bg-brand-500 text-black font-semibold text-sm tracking-wide transition-all duration-200 no-underline"
                >
                  {ctaLabel}
                  <ArrowRight size={16} className="ml-1.5 group-hover:translate-x-0.5 transition-transform duration-200" />
                </Link>
                <Link
                  href="/contact?type=partner"
                  className="btn-outline inline-flex items-center justify-center px-6 py-3 rounded-full border border-white/25 text-gray-200 font-semibold text-sm tracking-wide hover:bg-white/10 hover:text-brand-500 hover:border-white/40 no-underline"
                >
                  Partner With KCA
                </Link>
              </div>
            </AnimatedItem>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-brand-600/30 to-transparent" />
      </AnimatedSection>
    </>
  );
}
