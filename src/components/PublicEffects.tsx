"use client";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const SmoothScroll = dynamic(() => import("./SmoothScroll"), { ssr: false });
const PixelWaveButtons = dynamic(() => import("./PixelWaveButtons"), { ssr: false });
const FloatingButtons = dynamic(() => import("./FloatingButtons"), { ssr: false });

/** Loads smooth scrolling and marketing interaction effects on public pages only, keeping /mail and /manage lighter. */
export default function PublicEffects() {
  const path = usePathname();
  if (path.startsWith("/manage") || path === "/mail" || path.startsWith("/mail/") || path === "/book" || path.startsWith("/book/")) {
    return null;
  }
  return (
    <>
      <SmoothScroll />
      <PixelWaveButtons />
      <FloatingButtons />
    </>
  );
}
