import { describe, expect, it } from "vitest";
import {
  brandedTemplatePresets,
  cardFromLegacyTemplate,
  defaultTemplateCard,
  isBrandedTemplate,
  parseTemplateCard,
  renderBrandedEmailHtml,
  serializeTemplateCard,
  templatePlainBody,
  templatePreviewText,
} from "./template-card";
import { renderBrandSignatureHtml, defaultSignatureCard } from "./signature";

describe("KCA branded email template cards", () => {
  it("round-trips serialized JSON and clamps oversized bodies within 10,000 chars without corrupting JSON", () => {
    const card = defaultTemplateCard({
      theme: "quote",
      accent: "emerald",
      heading: "Your Eldoret Billboard Proposal",
      body: "Campaign details here. ".repeat(600),
      highlights: [
        { label: "Location", value: "Kisumu Ndogo Road" },
        { label: "Total", value: "KES 24,000" },
      ],
    });
    const encoded = serializeTemplateCard(card);
    expect(encoded.length).toBeLessThanOrEqual(10_000);
    expect(isBrandedTemplate(encoded)).toBe(true);
    const parsed = parseTemplateCard(encoded);
    expect(parsed).not.toBeNull();
    expect(parsed?.theme).toBe("quote");
    expect(parsed?.accent).toBe("emerald");
    expect(parsed?.highlights).toHaveLength(2);
    expect(templatePreviewText(encoded)).toContain("Your Eldoret Billboard Proposal");
    expect(templatePlainBody(encoded).length).toBeGreaterThan(100);
  });

  it("renders email-safe table HTML across all 4 themes and 3 accents with signature and escaped unsafe inputs", () => {
    const sigHtml = renderBrandSignatureHtml({
      ...defaultSignatureCard("victoria@kwetuconnectads.co.ke", "Victoria Ngeny"),
      role: "Booking Lead",
    });

    for (const theme of ["letterhead", "spotlight", "quote", "minimal"] as const) {
      for (const accent of ["gold", "emerald", "obsidian"] as const) {
        const card = defaultTemplateCard({
          theme,
          accent,
          eyebrow: "<script>alert(1)</script>KCA UPDATE",
          heading: "Quote & Dates",
          body: "**Bold slot** and [booking](https://kwetuconnectads.co.ke/book)\n- Line one",
          highlights: [{ label: "Ref", value: "KCA-99" }],
          ctaLabel: "Unsafe CTA",
          ctaUrl: "javascript:alert(2)",
        });
        const prodHtml = renderBrandedEmailHtml(card, undefined, { signatureHtml: sigHtml });
        expect(prodHtml).toContain(`data-kca-template="${theme}"`);
        expect(prodHtml).toContain(`data-kca-accent="${accent}"`);
        expect(prodHtml).toContain("<table");
        expect(prodHtml).toContain("https://kwetuconnectads.co.ke/images/kca-mail-mark.png");
        expect(prodHtml).toContain("<strong>Bold slot</strong>");
        expect(prodHtml).toContain("kca-signature");
        expect(prodHtml).not.toContain("<script>");
        expect(prodHtml).not.toContain("javascript:");
        expect(prodHtml).not.toContain("Unsafe CTA");

        const previewHtml = renderBrandedEmailHtml(card, undefined, { preview: true });
        expect(previewHtml).toContain('src="/images/kca-mail-mark.png"');
      }
    }
  });

  it("upgrades legacy plain-text templates safely and provides 5 KCA presets", () => {
    const upgraded = cardFromLegacyTemplate("Send your advert", "Please send an **MP4** or PNG.");
    expect(upgraded.heading).toBe("Send your advert");
    expect(upgraded.body).toBe("Please send an **MP4** or PNG.");
    expect(isBrandedTemplate("Just plain text.")).toBe(false);
    expect(templatePlainBody("Just plain text.")).toBe("Just plain text.");
    expect(templatePreviewText("Hello\nthere")).toBe("Hello there");
    expect(brandedTemplatePresets()).toHaveLength(5);
  });
});
