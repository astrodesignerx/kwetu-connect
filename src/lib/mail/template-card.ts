import { KCA_MAIL_LOGO_PREVIEW_URL, KCA_MAIL_LOGO_URL, safeHttpUrl } from "./signature";

export type EmailTemplateTheme = "letterhead" | "spotlight" | "quote" | "minimal";
export type EmailTemplateAccent = "gold" | "emerald" | "obsidian";

export interface EmailTemplateHighlight {
  label: string;
  value: string;
}

export interface EmailTemplateCard {
  v: 1;
  kind: "kca-template";
  theme: EmailTemplateTheme;
  accent: EmailTemplateAccent;
  eyebrow: string;
  heading: string;
  greeting: string;
  body: string;
  highlights: EmailTemplateHighlight[];
  ctaLabel: string;
  ctaUrl: string;
  closing: string;
  footerNote: string;
  showLogo: boolean;
}

const THEMES: EmailTemplateTheme[] = ["letterhead", "spotlight", "quote", "minimal"];
const ACCENTS: EmailTemplateAccent[] = ["gold", "emerald", "obsidian"];

const esc = (s: string) =>
  s.replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c]!);

const singleLine = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, max);

const multiLine = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);

const ACCENT_PALETTE: Record<
  EmailTemplateAccent,
  { bar: string; tint: string; border: string; pillBg: string; pillText: string; btnBg: string; btnText: string; link: string }
> = {
  gold: {
    bar: "#FBB040",
    tint: "#fbf7ef",
    border: "#e8d6b3",
    pillBg: "#fef0d2",
    pillText: "#7a4a05",
    btnBg: "#171615",
    btnText: "#FBB040",
    link: "#9a6008",
  },
  emerald: {
    bar: "#199364",
    tint: "#eef9f4",
    border: "#bde3d2",
    pillBg: "#dcf5e9",
    pillText: "#105e40",
    btnBg: "#13744f",
    btnText: "#ffffff",
    link: "#13744f",
  },
  obsidian: {
    bar: "#171615",
    tint: "#f5f3ef",
    border: "#d8d1c5",
    pillBg: "#ebe6de",
    pillText: "#2c241b",
    btnBg: "#171615",
    btnText: "#ffffff",
    link: "#4a3d2d",
  },
};

/** Returns a default branded KCA email template card. */
export function defaultTemplateCard(seed?: Partial<EmailTemplateCard>): EmailTemplateCard {
  return normaliseTemplateCard({
    theme: "letterhead",
    accent: "gold",
    eyebrow: "KWETU CONNECT ADVERTISING",
    heading: "Campaign update",
    greeting: "Hello,",
    body: "Thank you for choosing Kwetu Connect Advertising for your Eldoret LED billboard campaign.",
    highlights: [],
    ctaLabel: "View booking page",
    ctaUrl: "https://kwetuconnectads.co.ke/book",
    closing: "Warm regards,",
    footerNote: "Kwetu Connect Advertising | Kisumu Ndogo Road, Eldoret | kwetuconnectads.co.ke",
    showLogo: true,
    ...seed,
    v: 1,
    kind: "kca-template",
  });
}

/** Validates and clamps every field of a template card. */
export function normaliseTemplateCard(input: Partial<EmailTemplateCard>): EmailTemplateCard {
  const theme = THEMES.includes(input.theme as EmailTemplateTheme) ? (input.theme as EmailTemplateTheme) : "letterhead";
  const accent = ACCENTS.includes(input.accent as EmailTemplateAccent) ? (input.accent as EmailTemplateAccent) : "gold";
  const rawHighlights = Array.isArray(input.highlights) ? input.highlights : [];
  const highlights: EmailTemplateHighlight[] = rawHighlights
    .slice(0, 4)
    .map((h) => ({
      label: singleLine(h?.label, 48),
      value: singleLine(h?.value, 140),
    }))
    .filter((h) => h.label || h.value);

  return {
    v: 1,
    kind: "kca-template",
    theme,
    accent,
    eyebrow: singleLine(input.eyebrow, 80),
    heading: singleLine(input.heading, 140),
    greeting: singleLine(input.greeting, 100),
    body: multiLine(input.body, 7200),
    highlights,
    ctaLabel: singleLine(input.ctaLabel, 60),
    ctaUrl: singleLine(input.ctaUrl, 240),
    closing: singleLine(input.closing, 80),
    footerNote: singleLine(input.footerNote, 180),
    showLogo: input.showLogo !== false,
  };
}

/** Curated KCA branded email template presets for commercial correspondence. */
export function brandedTemplatePresets(): Array<{ id: string; name: string; description: string; card: EmailTemplateCard }> {
  return [
    {
      id: "editorial-letterhead",
      name: "Editorial Letterhead",
      description: "Dark KCA crest header for general client updates and proposals",
      card: defaultTemplateCard({
        theme: "letterhead",
        accent: "gold",
        eyebrow: "KWETU CONNECT ADVERTISING",
        heading: "Eldoret Digital Billboard Update",
        greeting: "Hello,",
        body: "Thank you for getting in touch with Kwetu Connect Advertising. Here are the latest details for your campaign on our Kisumu Ndogo Road LED screen in Eldoret.",
        highlights: [
          { label: "Location", value: "Kisumu Ndogo Road, Eldoret" },
          { label: "Screen hours", value: "06:00 to 22:00 EAT" },
        ],
        ctaLabel: "Plan dates and pricing",
        ctaUrl: "https://kwetuconnectads.co.ke/book",
      }),
    },
    {
      id: "advert-approved",
      name: "Advert Approved",
      description: "Emerald spotlight card confirming creative checks passed",
      card: defaultTemplateCard({
        theme: "spotlight",
        accent: "emerald",
        eyebrow: "CREATIVE REVIEW PASSED",
        heading: "Your advert is approved for broadcast",
        greeting: "Hello,",
        body: "Great news: your artwork has passed our technical and editorial checks and is scheduled to air on our Eldoret LED billboard.\n\nYou can follow your live play status and schedule at any time using your booking page below.",
        highlights: [
          { label: "Booking ref", value: "KCA-..." },
          { label: "Status", value: "Approved for broadcast" },
          { label: "Screen", value: "Kisumu Ndogo LED Screen" },
        ],
        ctaLabel: "Open booking status",
        ctaUrl: "https://kwetuconnectads.co.ke/book",
      }),
    },
    {
      id: "booking-quote",
      name: "Booking Quote & Proposal",
      description: "Structured commercial schedule summary with slot breakdown",
      card: defaultTemplateCard({
        theme: "quote",
        accent: "gold",
        eyebrow: "COMMERCIAL PROPOSAL",
        heading: "Your Eldoret Billboard Quote",
        greeting: "Hello,",
        body: "Thank you for your enquiry. Below is the proposed airtime plan for your campaign based on your preferred frequency and advert length.\n\nReply to this message to lock in these slots or request a tailored schedule.",
        highlights: [
          { label: "Screen", value: "Kisumu Ndogo Road, Eldoret" },
          { label: "Slot length", value: "15 seconds" },
          { label: "Frequency", value: "6 plays per hour" },
          { label: "Estimated total", value: "KES ..." },
        ],
        ctaLabel: "Review live availability",
        ctaUrl: "https://kwetuconnectads.co.ke/book",
      }),
    },
    {
      id: "payment-confirmed",
      name: "Payment Confirmed",
      description: "Clean green receipt confirmation for paid campaign slots",
      card: defaultTemplateCard({
        theme: "quote",
        accent: "emerald",
        eyebrow: "PAYMENT RECEIPT",
        heading: "Thank you, payment received",
        greeting: "Hello,",
        body: "We have confirmed your payment and reserved your campaign airtime on the Eldoret LED screen.\n\nIf you have not yet sent your final creative file, simply reply to this email with your MP4, PNG or JPEG artwork.",
        highlights: [
          { label: "Booking ref", value: "KCA-..." },
          { label: "Payment status", value: "Confirmed" },
          { label: "Next step", value: "Send creative or confirm live date" },
        ],
        ctaLabel: "Check booking confirmation",
        ctaUrl: "https://kwetuconnectads.co.ke/book",
      }),
    },
    {
      id: "artwork-specs",
      name: "Artwork Specs Request",
      description: "Minimal creative brief listing exact screen dimensions and format",
      card: defaultTemplateCard({
        theme: "minimal",
        accent: "obsidian",
        eyebrow: "ARTWORK BRIEF",
        heading: "Send your billboard creative",
        greeting: "Hello,",
        body: "Please send your artwork by replying to this email or uploading it from your booking link.\n\n- Keep key headlines large and high-contrast for roadside legibility\n- Video length should match your booked slot duration",
        highlights: [
          { label: "Accepted formats", value: "MP4, PNG or JPEG" },
          { label: "Dimensions", value: "16:9 landscape (min 768 x 432 px)" },
          { label: "Audio", value: "Screen plays without sound" },
        ],
        ctaLabel: "Upload artwork on booking page",
        ctaUrl: "https://kwetuconnectads.co.ke/book",
      }),
    },
  ];
}

/** Parses a stored branded template JSON string; returns null for plain-text templates. */
export function parseTemplateCard(raw: string): EmailTemplateCard | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<EmailTemplateCard> | null;
    if (!parsed || typeof parsed !== "object" || parsed.v !== 1 || parsed.kind !== "kca-template") return null;
    return normaliseTemplateCard(parsed);
  } catch {
    return null;
  }
}

/** Serialises a branded template card within the 10,000-char mail_templates.body limit. */
export function serializeTemplateCard(card: EmailTemplateCard): string {
  const clean = normaliseTemplateCard(card);
  let encoded = JSON.stringify(clean);
  if (encoded.length <= 10_000) return encoded;
  let body = clean.body;
  while (encoded.length > 10_000 && body.length > 0) {
    const step = Math.max(200, encoded.length - 9900);
    body = body.slice(0, Math.max(0, body.length - step)).trimEnd();
    encoded = JSON.stringify({ ...clean, body });
  }
  return encoded.length <= 10_000 ? encoded : JSON.stringify({ ...clean, body: "", footerNote: clean.footerNote.slice(0, 80) });
}

export function isBrandedTemplate(raw: string): boolean {
  return parseTemplateCard(raw) !== null;
}

/** Returns a single-line human summary for template list cards (never raw JSON). */
export function templatePreviewText(raw: string): string {
  const card = parseTemplateCard(raw);
  if (!card) return raw.replace(/\s+/g, " ").trim();
  const excerpt = card.body.replace(/\s+/g, " ").trim();
  if (card.heading && excerpt) return `${card.heading} | ${excerpt}`;
  return card.heading || excerpt || card.eyebrow || "Branded email template";
}

/** Returns the editable plain message body from either a branded template card or legacy text. */
export function templatePlainBody(raw: string): string {
  const card = parseTemplateCard(raw);
  return card ? card.body : raw;
}

/** Converts an existing plain-text template into a pre-filled KCA letterhead card without dropping copy. */
export function cardFromLegacyTemplate(name: string, rawBody: string): EmailTemplateCard {
  const existing = parseTemplateCard(rawBody);
  if (existing) return existing;
  return defaultTemplateCard({
    theme: "letterhead",
    accent: "gold",
    eyebrow: "KWETU CONNECT ADVERTISING",
    heading: singleLine(name, 140) || "Campaign update",
    body: multiLine(rawBody, 7200),
  });
}

const BULLET_LINE = /^\s*[-*\u2022]\s+(?=\S)/;
const NUMBERED_LINE = /^\s*\d{1,3}[.)]\s+(?=\S)/;

function formatInline(line: string, linkColor: string): string {
  const kept: string[] = [];
  const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
  return esc(line)
    .replace(/\[([^\]\n]{1,200})\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/gi, (_, label: string, url: string) =>
      keep(`<a href="${url}" style="color:${linkColor};font-weight:600;text-decoration:underline">${label}</a>`),
    )
    .replace(/\bhttps?:\/\/[^\s<\u0000]*[^\s<\u0000.,;:!?)\]'"]/gi, (url) =>
      keep(`<a href="${url}" style="color:${linkColor};text-decoration:underline">${url}</a>`),
    )
    .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*(?=\S)([^*\n]*?\S)\*(?=$|[\s.,;:!?)])/g, "$1<em>$2</em>")
    .replace(/(^|[\s(])_(?=\S)([^_\n]*?\S)_(?=$|[\s.,;:!?)])/g, "$1<em>$2</em>")
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]);
}

function formatEmailBody(text: string, linkColor: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((block) => {
      const out: string[] = [];
      let lines: string[] = [];
      let list: { tag: "ul" | "ol"; items: string[] } | null = null;
      const endLines = () => {
        if (lines.length) {
          out.push(
            `<p style="margin:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.62;color:#272017">${lines
              .map((l) => formatInline(l, linkColor))
              .join("<br>")}</p>`,
          );
          lines = [];
        }
      };
      const endList = () => {
        if (list) {
          out.push(
            `<${list.tag} style="margin:0 0 14px 0;padding-left:20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.62;color:#272017">${list.items
              .map((item) => `<li style="margin:0 0 5px 0">${formatInline(item, linkColor)}</li>`)
              .join("")}</${list.tag}>`,
          );
          list = null;
        }
      };
      for (const line of block.split("\n")) {
        const tag = BULLET_LINE.test(line) ? "ul" : NUMBERED_LINE.test(line) ? "ol" : null;
        if (!tag) {
          endList();
          lines.push(line);
          continue;
        }
        endLines();
        if (list && list.tag !== tag) endList();
        if (!list) list = { tag, items: [] };
        list.items.push(line.replace(tag === "ul" ? BULLET_LINE : NUMBERED_LINE, ""));
      }
      endLines();
      endList();
      return out.join("");
    })
    .join("");
}

function renderHighlightsTable(
  highlights: EmailTemplateHighlight[],
  theme: EmailTemplateTheme,
  palette: (typeof ACCENT_PALETTE)[EmailTemplateAccent],
): string {
  if (!highlights.length) return "";
  const isQuote = theme === "quote";
  const rows = highlights
    .map((h, i) => {
      const rowBg = isQuote && i % 2 === 1 ? palette.tint : "#ffffff";
      const borderTop = i === 0 ? `1px solid ${palette.border}` : "1px solid #ece5d8";
      return `<tr><td style="padding:9px 12px;border-top:${borderTop};background-color:${rowBg};font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#6c5f50;width:38%">${esc(h.label)}</td><td style="padding:9px 12px;border-top:${borderTop};background-color:${rowBg};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;color:#171615;text-align:right">${esc(h.value)}</td></tr>`;
    })
    .join("");

  const borderLeft = isQuote ? `border-left:4px solid ${palette.bar};` : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;margin:4px 0 18px 0;border:1px solid ${palette.border};${borderLeft}border-radius:8px;overflow:hidden">${rows}</table>`;
}

/**
 * Compiles a structured KCA email template card into table + inline-CSS HTML compatible with
 * Gmail, Outlook and Apple Mail. Strips unsafe links and escapes user text before formatting.
 */
export function renderBrandedEmailHtml(
  card: EmailTemplateCard,
  bodyOverride?: string,
  options?: { preview?: boolean; signatureHtml?: string },
): string {
  const clean = normaliseTemplateCard(card);
  const palette = ACCENT_PALETTE[clean.accent];
  const logoSrc = options?.preview ? KCA_MAIL_LOGO_PREVIEW_URL : KCA_MAIL_LOGO_URL;
  const ctaHref = clean.ctaLabel && clean.ctaUrl ? safeHttpUrl(clean.ctaUrl) : "";
  const bodySource = bodyOverride !== undefined ? bodyOverride : clean.body;
  const bodyHtml = formatEmailBody(bodySource, palette.link);
  const greetingHtml = clean.greeting
    ? `<p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:600;line-height:1.5;color:#171615">${esc(clean.greeting)}</p>`
    : "";
  const highlightsHtml = renderHighlightsTable(clean.highlights, clean.theme, palette);
  const ctaHtml = ctaHref
    ? clean.theme === "minimal"
      ? `<p style="margin:18px 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px"><a href="${esc(ctaHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;border:1px solid ${palette.bar};border-radius:8px;color:#171615;font-weight:700;text-decoration:none">${esc(clean.ctaLabel)}</a></p>`
      : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:18px 0 6px 0"><tr><td bgcolor="${palette.btnBg}" style="background-color:${palette.btnBg};border-radius:8px"><a href="${esc(ctaHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 20px;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;font-weight:700;line-height:1.2;color:${palette.btnText};text-decoration:none">${esc(clean.ctaLabel)}</a></td></tr></table>`
    : "";
  const closingHtml = clean.closing
    ? `<p style="margin:18px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.5;color:#3d3329">${esc(clean.closing)}</p>`
    : "";
  const sigHtml = options?.signatureHtml ? options.signatureHtml : "";
  const footerHtml = clean.footerNote
    ? `<tr><td style="padding:14px 28px;border-top:1px solid #ece5d8;background-color:#faf7f2;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;line-height:1.5;color:#746858">${esc(clean.footerNote)}</td></tr>`
    : "";

  const logoCell = (size: number, radius: number, paddingRight = 14) =>
    clean.showLogo
      ? `<td valign="middle" width="${size + paddingRight}" style="vertical-align:middle;padding:0 ${paddingRight}px 0 0"><img src="${esc(logoSrc)}" alt="Kwetu Connect Advertising" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;border:0;border-radius:${radius}px"></td>`
      : "";

  let headerRow = "";
  if (clean.theme === "letterhead") {
    headerRow = `<tr><td bgcolor="#171615" style="background-color:#171615;padding:20px 28px;border-bottom:3px solid ${palette.bar}"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse"><tr>${logoCell(42, 10, 14)}<td valign="middle" style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif">${clean.eyebrow ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${palette.bar};margin:0 0 3px 0">${esc(clean.eyebrow)}</div>` : ""}<div style="font-size:19px;font-weight:700;line-height:1.25;color:#ffffff">${esc(clean.heading || "Kwetu Connect Advertising")}</div></td></tr></table></td></tr>`;
  } else if (clean.theme === "spotlight") {
    headerRow = `<tr><td bgcolor="${palette.tint}" style="background-color:${palette.tint};border-top:4px solid ${palette.bar};border-bottom:1px solid ${palette.border};padding:22px 28px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse"><tr>${logoCell(40, 10, 14)}<td valign="middle" style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif">${clean.eyebrow ? `<div style="margin:0 0 6px 0"><span style="display:inline-block;padding:3px 9px;border-radius:99px;background-color:${palette.pillBg};color:${palette.pillText};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase">${esc(clean.eyebrow)}</span></div>` : ""}<div style="font-size:21px;font-weight:700;line-height:1.22;color:#171615">${esc(clean.heading || "Kwetu Connect Advertising")}</div></td></tr></table></td></tr>`;
  } else if (clean.theme === "quote") {
    headerRow = `<tr><td style="padding:22px 28px 18px 28px;border-top:4px solid ${palette.bar};border-bottom:1px solid #ece5d8;background-color:#ffffff"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse"><tr>${logoCell(36, 8, 12)}<td valign="middle" style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif"><div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${palette.link}">${esc(clean.eyebrow || "KWETU CONNECT ADVERTISING")}</div><div style="font-size:20px;font-weight:700;line-height:1.25;color:#171615;margin-top:2px">${esc(clean.heading || "Commercial Proposal")}</div></td></tr></table></td></tr>`;
  } else {
    headerRow = `<tr><td style="padding:24px 28px 14px 28px;border-top:2px solid ${palette.bar};background-color:#ffffff"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse"><tr>${logoCell(32, 8, 12)}<td valign="middle" style="vertical-align:middle;font-family:Arial,Helvetica,sans-serif">${clean.eyebrow ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#746858">${esc(clean.eyebrow)}</div>` : ""}${clean.heading ? `<div style="font-size:19px;font-weight:700;line-height:1.25;color:#171615;margin-top:2px">${esc(clean.heading)}</div>` : ""}</td></tr></table></td></tr>`;
  }

  return `<div data-kca-template="${esc(clean.theme)}" data-kca-accent="${esc(clean.accent)}" style="margin:0;padding:8px 0;font-family:Arial,Helvetica,sans-serif"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background-color:#ffffff;border:1px solid #e7dfd3;border-radius:12px;overflow:hidden">${headerRow}<tr><td style="padding:24px 28px 26px 28px;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif">${greetingHtml}${bodyHtml}${highlightsHtml}${ctaHtml}${closingHtml}${sigHtml}</td></tr>${footerHtml}</table></div>`;
}
