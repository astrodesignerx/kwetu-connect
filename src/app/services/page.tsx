import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Broadcast, GlobeHemisphereEast, Play, Plus } from "@phosphor-icons/react/ssr";
import AnimatedSection from "@/components/AnimatedSection";
import AnimatedItem from "@/components/AnimatedItem";
import SpotlightHover from "@/components/SpotlightHover";
import { DEFAULT_SETTINGS } from "@/lib/booking";

export const metadata: Metadata = {
  title: "Services & Buying | DOOH Advertising in Eldoret, Kenya",
  description:
    "Flexible Digital Out-of-Home (DOOH) advertising in Eldoret for brands, media agencies, and pDOOH partners. Request a customised rate card and availability.",
  alternates: { canonical: "/services" },
};

const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

const weekdayScreen = DEFAULT_SETTINGS.screenHours[1];
const weekendScreen = DEFAULT_SETTINGS.screenHours[5];

const durationGuides: Record<number, string> = {
  5: "Crisp brand reminders and short countdowns.",
  10: "Standard high-frequency roadside spot.",
  15: "Product launches, offers, and clear calls to action.",
  20: "Expanded storytelling for retail and institutions.",
  30: "Full-feature motion showcase for flagship campaigns.",
};

export default function ServicesPage() {
  return (
    <>
      <section className="relative py-[calc(7rem+30px)] lg:py-[calc(9rem+30px)] bg-ink text-white overflow-hidden">
        <div className="absolute -top-[88px] left-0 right-0 bottom-0 bg-cover bg-center hero-bg" style={{ backgroundImage: "url('/images/hero-city.webp')" }} />
        <div className="absolute -top-[88px] left-0 right-0 bottom-0 bg-gradient-to-r from-black/95 via-black/80 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="section-label inline-block text-xs font-semibold text-brand-600 uppercase tracking-[0.15em] mb-5">
              DOOH Services
            </span>
            <h1 className="text-[2rem] xs:text-[2.5rem] sm:text-5xl lg:text-[4.5rem] font-extrabold leading-tight tracking-[-0.02em] mb-6">
              A single DOOH screen<br />
              in Eldoret&apos;s busiest corridor
            </h1>
            <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-2xl">
              We partner with local businesses, national brands, media agencies,
              and pDOOH platforms to deliver high-frequency digital outdoor
              visibility across Eldoret and the North Rift.
            </p>
          </div>
        </div>
      </section>

      <AnimatedSection className="py-20 lg:py-24 bg-white" threshold={0.05}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12 max-w-3xl">
            <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold leading-tight tracking-[-0.02em] text-black">
              How buying works
            </h2>
            <p className="text-sm text-gray-500 leading-relaxed mt-4 max-w-xl">
              Every campaign is structured around your spot duration, hourly
              play frequency, selected days, and time blocks. Share your
              campaign brief to receive our current rate card and live
              availability.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {DEFAULT_SETTINGS.lengths.map((length, i) => (
              <AnimatedItem key={length} delay={Math.min(i + 1, 5)} animateClass="animate-fade-up-slow">
                <div className="tier-card relative rounded-2xl border p-6 h-full flex flex-col bg-surface-raised text-white border-white/5">
                  <span className="text-[0.6875rem] uppercase tracking-wider font-semibold text-gray-400">
                    Spot Duration
                  </span>
                  <h3 className="text-2xl font-bold font-display mb-4 text-white">
                    {length} seconds
                  </h3>
                  <p className="text-xs text-gray-400 leading-relaxed mt-auto border-t border-white/10 pt-4">
                    {durationGuides[length] ?? "Flexible digital outdoor slot on our 16:9 screen."}
                  </p>
                </div>
              </AnimatedItem>
            ))}
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col">
              <div className="flex items-center gap-2 text-brand-700 mb-3">
                <Broadcast size={20} weight="bold" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Schedule &amp; Frequency
                </span>
              </div>
              <h3 className="text-xl font-bold font-display text-black mb-3">
                Flexible dayparting and share of voice
              </h3>
              <ul className="space-y-3 text-sm text-gray-600 leading-relaxed flex-1">
                <li>
                  <strong className="text-black">Operating hours:</strong>{" "}
                  {formatHour(weekdayScreen.open)} to {formatHour(weekdayScreen.close)}{" "}
                  Monday to Thursday, and {formatHour(weekendScreen.open)} to{" "}
                  {formatHour(weekendScreen.close)} Friday to Sunday.
                </li>
                <li>
                  <strong className="text-black">Targeted time blocks:</strong>{" "}
                  Choose Morning, Midday, Afternoon, Evening, or Late blocks, or
                  run full-day schedules across the week.
                </li>
                <li>
                  <strong className="text-black">High-frequency rotation:</strong>{" "}
                  From steady hourly presence up to{" "}
                  {DEFAULT_SETTINGS.maxPlaysPerAdvertiserPerHour} plays per hour
                  (every 2 minutes), with volume incentives for longer and
                  higher-frequency campaigns.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-black/10 bg-ink text-white p-6 sm:p-8 shadow-sm flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-500 block mb-3">
                  Rate Card &amp; Availability
                </span>
                <h3 className="text-xl sm:text-2xl font-bold font-display text-white mb-3">
                  Request a tailored DOOH quotation
                </h3>
                <p className="text-sm text-gray-300 leading-relaxed mb-4">
                  Tell us your target dates, preferred spot duration, and
                  audience goals. Our team confirms screen availability and
                  prepares a tailored rate card within one business day.
                </p>
                <p className="text-xs text-gray-400 leading-relaxed mb-6">
                  All quotations are issued exclusive of 16% VAT. Space is
                  confirmed in writing prior to payment, with Proof-of-Play and
                  delivery verification available for campaigns.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/contact"
                  className="group btn-sweep inline-flex items-center justify-center px-6 py-3 rounded-full bg-brand-500 text-black font-semibold text-sm tracking-wide transition-all duration-200 no-underline"
                >
                  Request Rate Card
                  <ArrowRight size={14} className="ml-1.5 group-hover:translate-x-0.5 transition-transform duration-200" />
                </Link>
                <Link
                  href="/billboard"
                  className="btn-outline inline-flex items-center justify-center px-6 py-3 rounded-full border border-white/25 text-gray-200 font-semibold text-sm tracking-wide hover:bg-white/10 hover:text-brand-500 hover:border-white/40 no-underline"
                >
                  View Screen Specs
                </Link>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-500 leading-relaxed mt-10 text-center">
            All campaigns are reviewed prior to broadcast for compliance with
            Kenyan advertising standards.
          </p>
        </div>
      </AnimatedSection>

      <AnimatedSection className="relative py-20 lg:py-24 bg-ink overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/images/traffic-transit.webp')" }} />
        <div className="absolute inset-0 bg-black/70" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-2xl sm:text-3xl font-bold text-white max-w-3xl mx-auto leading-snug">
            35,000-55,000+ estimated daily corridor pass-by (OTS) on one
            strategically placed DOOH screen at Langas Junction.
          </p>
        </div>
      </AnimatedSection>

      <AnimatedSection className="py-20 lg:py-24 bg-ink">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AnimatedItem delay={1}>
            <div className="mb-12">
              <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold leading-tight tracking-[-0.02em] text-white">
                Campaign, creative, and
                <br />
                partner support
              </h2>
            </div>
          </AnimatedItem>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <AnimatedItem delay={2}>
              <SpotlightHover>
                <div className="mission-vision-card relative rounded-2xl border border-white/5 bg-surface-raised p-8 min-h-[320px] flex flex-col">
                  <div className="relative flex-1 flex flex-col">
                    <Plus size={40} weight="light" className="text-brand-500 mb-5" />
                    <h3 className="text-xl font-bold font-display text-white mb-3">
                      Enterprise &amp; Agency Campaigns
                    </h3>
                    <p className="text-base text-gray-400 leading-relaxed mb-6 flex-1">
                      Invoice billing for corporate and agency bookings, up to
                      3 rotating creatives per campaign, scheduled Proof-of-Play
                      delivery reports, dedicated account coordination, and
                      full-event screen takeovers.
                    </p>
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-brand-400 transition-colors no-underline mt-auto"
                    >
                      Talk to sales
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </SpotlightHover>
            </AnimatedItem>
            <AnimatedItem delay={3}>
              <SpotlightHover>
                <div className="mission-vision-card relative rounded-2xl border border-white/5 bg-surface-raised p-8 min-h-[320px] flex flex-col">
                  <div className="relative flex-1 flex flex-col">
                    <Play size={40} weight="fill" className="text-brand-500 mb-5" />
                    <h3 className="text-xl font-bold font-display text-white mb-3">
                      Creative &amp; Design Support
                    </h3>
                    <p className="text-base text-gray-400 leading-relaxed mb-6 flex-1">
                      Need artwork built or adapted for outdoor viewing? We
                      produce still and motion DOOH adverts sized for our 16:9
                      display (768 x 432 native / 1920 x 1080 master) with high
                      contrast for roadside legibility.
                    </p>
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-brand-400 transition-colors no-underline mt-auto"
                    >
                      Brief the creative team
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </SpotlightHover>
            </AnimatedItem>
            <AnimatedItem delay={4}>
              <SpotlightHover>
                <div className="mission-vision-card relative rounded-2xl border border-white/5 bg-surface-raised p-8 min-h-[320px] flex flex-col">
                  <div className="relative flex-1 flex flex-col">
                    <GlobeHemisphereEast size={40} weight="light" className="text-brand-500 mb-5" />
                    <h3 className="text-xl font-bold font-display text-white mb-3">
                      pDOOH &amp; Media Partnerships
                    </h3>
                    <p className="text-base text-gray-400 leading-relaxed mb-6 flex-1">
                      We work with SSPs, DSPs, and regional media aggregators
                      seeking verified North Rift digital outdoor supply.
                      Request our KCA Media Owner Inventory Profile for screen
                      metadata and integration options.
                    </p>
                    <Link
                      href="/contact?type=partner"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-brand-400 transition-colors no-underline mt-auto"
                    >
                      Explore partnership
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </SpotlightHover>
            </AnimatedItem>
          </div>
        </div>
      </AnimatedSection>
    </>
  );
}
