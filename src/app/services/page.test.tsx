import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ServicesPage, { metadata } from "./page";

describe("/services page pricing", () => {
  it("reflects KES 2/s ex-VAT rates, discount ladder, and three example bookings", () => {
    const html = renderToStaticMarkup(<ServicesPage />);

    expect(metadata.description).toContain("KES 2 a second (ex-VAT)");
    expect(html).toContain("Plays &amp; Prices");
    expect(html).toContain("We sell plays");
    expect(html).toContain("KES 2 a second (ex-VAT), so a 10 s play costs KES 20");
    expect(html).not.toContain("KES 1 a second");
    expect(html).not.toContain("Prices include VAT");

    // Length cards (5 s .. 30 s at KES 2/s)
    for (const amount of ["KES 10", "KES 20", "KES 30", "KES 40", "KES 60"]) {
      expect(html).toContain(amount);
    }

    // Discount ladder 10 s play prices (0%, 10%, 20%, 30% off KES 20)
    for (const amount of ["KES 20", "KES 18", "KES 16", "KES 14"]) {
      expect(html).toContain(amount);
    }

    // Pricing rules and VAT disclosure
    expect(html).toContain("The smallest order is KES 3,000 (ex-VAT).");
    expect(html).toContain("Prices exclude 16% VAT.");

    // Three example bookings (ex-VAT + inc. 16% VAT)
    expect(html).toContain("Small shop");
    expect(html).toContain("KES 6,400");
    expect(html).toContain("KES 7,424 inc. 16% VAT");

    expect(html).toContain("Growing business");
    expect(html).toContain("KES 29,160");
    expect(html).toContain("KES 33,826 inc. 16% VAT");

    expect(html).toContain("Large organisation");
    expect(html).toContain("KES 297,360");
    expect(html).toContain("KES 344,938 inc. 16% VAT");

    // Support section reflects updated 30 plays/hr cap and design prices
    expect(html).toContain("Design and");
    expect(html).toContain("more than 30 plays an hour");
    expect(html).toContain("KES 1,500");
    expect(html).toContain("KES 5,000");
  });
});
