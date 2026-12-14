import type { MetadataRoute } from "next";
import { PUBLIC_BOOKING_OPEN } from "@/lib/public-booking";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: PUBLIC_BOOKING_OPEN ? ["/book/q", "/book/find", "/manage", "/mail"] : ["/book", "/manage", "/mail"],
    },
    sitemap: "https://kwetuconnectads.co.ke/sitemap.xml",
  };
}
