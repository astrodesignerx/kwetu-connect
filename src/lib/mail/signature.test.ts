import { describe, expect, it } from "vitest";
import { signatureHtml } from "@/components/mail/mail-format";
import {
  KCA_MAIL_LOGO_URL,
  cardFromLegacyText,
  defaultSignatureCard,
  normaliseWhatsappDigits,
  parseSignatureCard,
  renderBrandSignatureHtml,
  safeHttpUrl,
  serializeSignatureCard,
  signaturePlainText,
  signatureSummary,
} from "./signature";

describe("KCA brand email signature", () => {
  it("serialises, parses and caps length safely under 2,000 characters", () => {
    const starter = defaultSignatureCard("vngeny@kwetuconnectads.co.ke", "Victoria Ngeny");
    const raw = serializeSignatureCard({
      ...starter,
      role: "Advertising & Bookings Lead",
      phone: "+254 729 911 021",
    });
    const parsed = parseSignatureCard(raw);
    expect(parsed).toMatchObject({
      kcaSignature: 1,
      layout: "classic",
      name: "Victoria Ngeny",
      role: "Advertising & Bookings Lead",
      phone: "+254 729 911 021",
      email: "vngeny@kwetuconnectads.co.ke",
    });

    // Extreme lengths still fit the 2,000-char database constraint.
    const huge = serializeSignatureCard({
      kcaSignature: 1,
      layout: "classic",
      closing: "a".repeat(200),
      name: "b".repeat(200),
      role: "c".repeat(200),
      company: "d".repeat(200),
      phone: "+254 700 000 000",
      whatsapp: "+254 700 000 000",
      email: "staff@kwetuconnectads.co.ke",
      website: "kwetuconnectads.co.ke",
      location: "e".repeat(200),
      ctaLabel: "f".repeat(200),
      ctaUrl: "https://kwetuconnectads.co.ke/" + "g".repeat(200),
      showLogo: true,
    });
    expect(huge.length).toBeLessThanOrEqual(2000);
    expect(parseSignatureCard(huge)).not.toBeNull();

    // An empty card collapses cleanly to "" so no empty container is saved or sent.
    expect(serializeSignatureCard({
      kcaSignature: 1,
      layout: "classic",
      closing: "Warm regards,",
      name: "",
      role: "",
      company: "",
      phone: "",
      whatsapp: "",
      email: "",
      website: "",
      location: "",
      ctaLabel: "",
      ctaUrl: "",
      showLogo: true,
    })).toBe("");
  });

  it("compiles table-based inline-CSS HTML with PNG logo and Kenyan WhatsApp links", () => {
    expect(normaliseWhatsappDigits("0729 911 021")).toBe("254729911021");
    expect(safeHttpUrl("kwetuconnectads.co.ke/book")).toBe("https://kwetuconnectads.co.ke/book");
    expect(safeHttpUrl("javascript:alert(1)")).toBe("");

    const card = {
      ...defaultSignatureCard("chumz@kwetuconnectads.co.ke", "Chumz"),
      role: "Sales Executive",
      phone: "0729 911 021",
    };
    const html = renderBrandSignatureHtml(card);
    expect(html).toContain("<table role=\"presentation\"");
    expect(html).toContain(`src="${KCA_MAIL_LOGO_URL}"`);
    expect(html).toContain('width="58" height="58"');
    expect(html).toContain("border-left:3px solid #FBB040");
    expect(html).toContain('href="tel:0729911021"');
    expect(html).toContain('href="https://wa.me/254729911021"');
    expect(html).toContain('href="mailto:chumz@kwetuconnectads.co.ke"');
    expect(html).toContain('href="https://kwetuconnectads.co.ke/book"');
    expect(html).not.toContain("<style");
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("display:flex");

    const compact = renderBrandSignatureHtml({ ...card, layout: "compact", showLogo: false });
    expect(compact).toContain("border-top:2px solid #FBB040");
    expect(compact).not.toContain("<img");
  });

  it("escapes HTML and rejects unsafe URL schemes while keeping Markdown legacy compatibility", () => {
    const html = renderBrandSignatureHtml({
      ...defaultSignatureCard("staff@kwetuconnectads.co.ke", "<script>alert(1)</script>"),
      website: "javascript:alert(2)",
      ctaLabel: "Click",
      ctaUrl: "data:text/html,evil",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text/html");

    expect(signatureHtml("Rose\n**KCA**")).toBe('<div class="kca-signature" style="margin-top:18px"><p>Rose<br><strong>KCA</strong></p></div>');
    const serialized = serializeSignatureCard({
      ...defaultSignatureCard("vngeny@kwetuconnectads.co.ke", "Victoria Ngeny"),
      role: "Advertising Lead",
      phone: "+254 729 911 021",
    });
    expect(signatureHtml(serialized)).toContain("data-kca-signature=\"1\"");
    expect(signatureSummary(serialized)).toBe("Victoria Ngeny | Advertising Lead | +254 729 911 021");
    expect(signaturePlainText(serialized)).toContain("Victoria Ngeny\nAdvertising Lead | Kwetu Connect Advertising");
  });

  it("migrates legacy plain-text signatures into structured brand card fields", () => {
    const migrated = cardFromLegacyText("Kind regards,\nVictoria Ngeny\nBookings Lead\n+254 729 911 021\nvngeny@kwetuconnectads.co.ke", "");
    expect(migrated).toMatchObject({
      closing: "Kind regards,",
      name: "Victoria Ngeny",
      role: "Bookings Lead",
      phone: "+254 729 911 021",
      email: "vngeny@kwetuconnectads.co.ke",
    });
  });
});
