export const KCA_MAIL_LOGO_URL = "https://kwetuconnectads.co.ke/images/kca-mail-mark.png";
export const KCA_MAIL_LOGO_PREVIEW_URL = "/images/kca-mail-mark.png";

export type SignatureLayout = "classic" | "compact";

export interface SignatureCard {
  kcaSignature: 1;
  layout: SignatureLayout;
  closing: string;
  name: string;
  role: string;
  company: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  location: string;
  ctaLabel: string;
  ctaUrl: string;
  showLogo: boolean;
}

const SINGLE_LINE = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, max);

const esc = (s: string) =>
  s.replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c]!);

/** Returns a default branded KCA signature starter populated from mailbox context. */
export function defaultSignatureCard(email = "", staffName = ""): SignatureCard {
  return {
    kcaSignature: 1,
    layout: "classic",
    closing: "Warm regards,",
    name: SINGLE_LINE(staffName, 80),
    role: "",
    company: "Kwetu Connect Advertising",
    phone: "",
    whatsapp: "",
    email: SINGLE_LINE(email, 120),
    website: "kwetuconnectads.co.ke",
    location: "Kisumu Ndogo Road, Eldoret",
    ctaLabel: "Book our Eldoret DOOH screen",
    ctaUrl: "https://kwetuconnectads.co.ke/book",
    showLogo: true,
  };
}

/** Validates http/https URLs or bare domains; rejects javascript:, data:, and invalid schemes. */
export function safeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return "";
  let candidate = "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) candidate = trimmed;
  else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(?:[/?#].*)?$/i.test(trimmed)) candidate = `https://${trimmed}`;
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

/** Converts a Kenyan or international phone string into clean wa.me digits, or "" if invalid. */
export function normaliseWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  return digits.length >= 9 && digits.length <= 15 ? digits : "";
}

function safeTelHref(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 6) return "";
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

function safeMailtoHref(raw: string): string {
  const clean = raw.trim();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(clean) ? `mailto:${clean}` : "";
}

function cleanCard(input: Partial<SignatureCard>): SignatureCard {
  return {
    kcaSignature: 1,
    layout: input.layout === "compact" ? "compact" : "classic",
    closing: SINGLE_LINE(input.closing, 60),
    name: SINGLE_LINE(input.name, 80),
    role: SINGLE_LINE(input.role, 100),
    company: SINGLE_LINE(input.company, 100),
    phone: SINGLE_LINE(input.phone, 40),
    whatsapp: SINGLE_LINE(input.whatsapp, 40),
    email: SINGLE_LINE(input.email, 120),
    website: SINGLE_LINE(input.website, 120),
    location: SINGLE_LINE(input.location, 120),
    ctaLabel: SINGLE_LINE(input.ctaLabel, 60),
    ctaUrl: SINGLE_LINE(input.ctaUrl, 200),
    showLogo: input.showLogo !== false,
  };
}

/** Parses a stored structured KCA signature JSON string, returning null for plain-text signatures. */
export function parseSignatureCard(raw: string): SignatureCard | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<SignatureCard> | null;
    if (!parsed || typeof parsed !== "object" || parsed.kcaSignature !== 1) return null;
    return cleanCard(parsed);
  } catch {
    return null;
  }
}

/** Serialises a signature card for the existing 2,000-char storage column; returns "" if empty. */
export function serializeSignatureCard(card: SignatureCard): string {
  const clean = cleanCard(card);
  const contentFields = [
    clean.name,
    clean.role,
    clean.company,
    clean.phone,
    clean.whatsapp,
    clean.email,
    clean.website,
    clean.location,
    clean.ctaLabel,
  ];
  if (contentFields.every((v) => !v)) return "";
  let encoded = JSON.stringify(clean);
  if (encoded.length > 2000) {
    const trimmed: SignatureCard = {
      ...clean,
      ctaUrl: clean.ctaUrl.slice(0, 120),
      location: clean.location.slice(0, 80),
      website: clean.website.slice(0, 80),
      company: clean.company.slice(0, 80),
      role: clean.role.slice(0, 70),
    };
    encoded = JSON.stringify(trimmed);
  }
  return encoded.slice(0, 2000);
}

function safeLogoSrc(url?: string): string {
  if (!url) return KCA_MAIL_LOGO_URL;
  if (url.startsWith("/") && !url.startsWith("//") && !/\s/.test(url)) return url;
  return safeHttpUrl(url) || KCA_MAIL_LOGO_URL;
}

function displayWebsite(raw: string): string {
  return raw.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

function contactParts(card: SignatureCard) {
  const phoneDigits = normaliseWhatsappDigits(card.phone);
  const waSource = card.whatsapp.trim() || card.phone.trim();
  const waDigits = normaliseWhatsappDigits(waSource);
  const tel = card.phone ? safeTelHref(card.phone) : "";
  const mail = card.email ? safeMailtoHref(card.email) : "";
  const siteUrl = card.website ? safeHttpUrl(card.website) : "";
  const siteText = displayWebsite(card.website);
  const ctaHref = card.ctaLabel && card.ctaUrl ? safeHttpUrl(card.ctaUrl) : "";

  const phoneHtml = card.phone
    ? tel
      ? `<a href="${esc(tel)}" style="color:#1d160d;text-decoration:none">${esc(card.phone)}</a>`
      : esc(card.phone)
    : "";

  let waHtml = "";
  if (waDigits && (card.whatsapp.trim() || phoneDigits)) {
    const label = card.whatsapp.trim() && waDigits !== phoneDigits ? `WhatsApp: ${card.whatsapp.trim()}` : "WhatsApp";
    waHtml = `<a href="https://wa.me/${waDigits}" target="_blank" rel="noopener noreferrer" style="color:#13744f;font-weight:600;text-decoration:none">${esc(label)}</a>`;
  }

  const emailHtml = card.email
    ? mail
      ? `<a href="${esc(mail)}" style="color:#1d160d;text-decoration:none">${esc(card.email)}</a>`
      : esc(card.email)
    : "";

  const siteHtml = siteText && siteUrl
    ? `<a href="${esc(siteUrl)}" target="_blank" rel="noopener noreferrer" style="color:#9a6008;font-weight:600;text-decoration:none">${esc(siteText)}</a>`
    : "";

  return { phoneHtml, waHtml, emailHtml, siteUrl, siteHtml, ctaHref };
}

/**
 * Compiles a structured KCA signature card into email-safe table + inline CSS HTML.
 * Uses no <style> blocks, SVG images, flexbox or grid so Gmail, Outlook and Apple Mail render it intact.
 */
export function renderBrandSignatureHtml(card: SignatureCard, options?: { logoUrl?: string }): string {
  const clean = cleanCard(card);
  const logoSrc = safeLogoSrc(options?.logoUrl);
  const { phoneHtml, waHtml, emailHtml, siteUrl, siteHtml, ctaHref } = contactParts(clean);
  const sep = `<span style="color:#b8ab9a"> | </span>`;

  const logoImg = (size: number, radius: number) => {
    const img = `<img src="${esc(logoSrc)}" alt="Kwetu Connect Advertising" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;border:0;border-radius:${radius}px">`;
    return siteUrl
      ? `<a href="${esc(siteUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;border:0">${img}</a>`
      : img;
  };

  const roleCompanyHtml = [
    clean.role ? `<span style="font-weight:600;color:#8a5a10">${esc(clean.role)}</span>` : "",
    clean.company ? `<span style="color:#5f5444">${esc(clean.company)}</span>` : "",
  ]
    .filter(Boolean)
    .join(sep);

  if (clean.layout === "compact") {
    const closingHtml = clean.closing
      ? `<p style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#3d3329">${esc(clean.closing)}</p>`
      : "";
    const topLine = [
      clean.name ? `<strong style="color:#1d160d;font-weight:700">${esc(clean.name)}</strong>` : "",
      roleCompanyHtml,
    ]
      .filter(Boolean)
      .join(sep);
    const metaParts = [phoneHtml, waHtml, emailHtml, siteHtml].filter(Boolean);
    if (clean.location) metaParts.push(`<span style="color:#706554">${esc(clean.location)}</span>`);
    if (ctaHref) {
      metaParts.push(
        `<a href="${esc(ctaHref)}" target="_blank" rel="noopener noreferrer" style="color:#9a6008;font-weight:700;text-decoration:underline">${esc(clean.ctaLabel)}</a>`,
      );
    }
    const logoCell = clean.showLogo
      ? `<td valign="top" style="vertical-align:top;padding:10px 12px 0 0">${logoImg(36, 8)}</td>`
      : "";
    return `<div class="kca-signature" data-kca-signature="1" style="margin-top:18px;font-family:Arial,Helvetica,sans-serif">${closingHtml}<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-top:2px solid #FBB040;font-family:Arial,Helvetica,sans-serif"><tr>${logoCell}<td valign="top" style="vertical-align:top;padding:10px 0 0 0;font-family:Arial,Helvetica,sans-serif">${topLine ? `<div style="font-size:13.5px;line-height:1.35">${topLine}</div>` : ""}${metaParts.length ? `<div style="font-size:12px;line-height:1.5;color:#3d3329;margin-top:3px">${metaParts.join(sep)}</div>` : ""}</td></tr></table></div>`;
  }

  const closingHtml = clean.closing
    ? `<p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#3d3329">${esc(clean.closing)}</p>`
    : "";
  const phoneRow = [phoneHtml, waHtml].filter(Boolean).join(sep);
  const webRow = [emailHtml, siteHtml].filter(Boolean).join(sep);
  const ctaTable = ctaHref
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:10px"><tr><td bgcolor="#1d160d" style="background-color:#1d160d;border-radius:6px"><a href="${esc(ctaHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 12px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;line-height:1.2;color:#FBB040;text-decoration:none">${esc(clean.ctaLabel)}</a></td></tr></table>`
    : "";
  const logoCell = clean.showLogo
    ? `<td valign="top" style="vertical-align:top;padding:2px 16px 0 0">${logoImg(58, 12)}</td>`
    : "";

  return `<div class="kca-signature" data-kca-signature="1" style="margin-top:18px;font-family:Arial,Helvetica,sans-serif">${closingHtml}<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Arial,Helvetica,sans-serif"><tr>${logoCell}<td valign="top" style="vertical-align:top;border-left:3px solid #FBB040;padding:0 0 0 16px;font-family:Arial,Helvetica,sans-serif">${clean.name ? `<div style="font-size:16px;font-weight:700;line-height:1.25;color:#1d160d">${esc(clean.name)}</div>` : ""}${roleCompanyHtml ? `<div style="font-size:13px;line-height:1.4;margin-top:2px">${roleCompanyHtml}</div>` : ""}${phoneRow ? `<div style="font-size:12.5px;line-height:1.5;color:#3d3329;margin-top:7px">${phoneRow}</div>` : ""}${webRow ? `<div style="font-size:12.5px;line-height:1.5;color:#3d3329;margin-top:${phoneRow ? "2px" : "7px"}">${webRow}</div>` : ""}${clean.location ? `<div style="font-size:11.5px;line-height:1.4;color:#706554;margin-top:4px">${esc(clean.location)}</div>` : ""}${ctaTable}</td></tr></table></div>`;
}

/** Readable plain-text fallback for clipboard copying or non-HTML mail parts. */
export function signaturePlainText(raw: string): string {
  const card = parseSignatureCard(raw);
  if (!card) return raw.trim();
  const lines: string[] = [];
  if (card.closing) lines.push(card.closing);
  if (card.name) lines.push(card.name);
  const org = [card.role, card.company].filter(Boolean).join(" | ");
  if (org) lines.push(org);
  const waDigits = normaliseWhatsappDigits(card.whatsapp);
  const phoneDigits = normaliseWhatsappDigits(card.phone);
  const contact = [
    card.phone,
    card.whatsapp && waDigits && waDigits !== phoneDigits ? `WhatsApp: ${card.whatsapp}` : "",
    card.email,
    displayWebsite(card.website),
  ]
    .filter(Boolean)
    .join(" | ");
  if (contact) lines.push(contact);
  if (card.location) lines.push(card.location);
  const ctaHref = card.ctaLabel && card.ctaUrl ? safeHttpUrl(card.ctaUrl) : "";
  if (ctaHref) lines.push(`${card.ctaLabel}: ${ctaHref}`);
  return lines.join("\n");
}

/** Compact single-line summary shown next to the Signature checkbox in MailCompose. */
export function signatureSummary(raw: string): string {
  const card = parseSignatureCard(raw);
  if (card) {
    return [card.name, card.role || card.company, card.phone || card.email]
      .filter(Boolean)
      .join(" | ");
  }
  return raw
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/(^|\s)[*_]|[*_](?=\s|$)/gm, "$1")
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" | ");
}

/** Best-effort conversion from a legacy plain-text signature into a structured brand card. */
export function cardFromLegacyText(raw: string, fallbackEmail = "", staffName = ""): SignatureCard {
  const starter = defaultSignatureCard(fallbackEmail, staffName);
  if (!raw.trim()) return starter;
  const cleanLines = raw
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, "$1 $2")
    .replace(/\*\*/g, "")
    .replace(/(^|\s)[*_]|[*_](?=\s|$)/gm, "$1")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let closing = "";
  let phone = "";
  let email = "";
  let website = "";
  const leftover: string[] = [];

  for (const line of cleanLines) {
    if (!closing && /^(warm\s+regards|kind\s+regards|regards|best\s+regards|best|sincerely|cheers|thank\s+you|thanks)[,.!]?$/i.test(line)) {
      closing = line;
      continue;
    }
    const emailHit = line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailHit && !email) email = emailHit[0].toLowerCase();
    const urlHit = line.match(/https?:\/\/[^\s]+|\b(?:[a-z0-9-]+\.)+(?:co\.ke|com|org|net)(?:\/[^\s]*)?/i);
    if (urlHit && !website) website = urlHit[0];
    const phoneHit = line.match(/\+?\d[\d\s()-]{7,}\d/);
    if (phoneHit && !phone) phone = phoneHit[0].trim();

    const remainder = line
      .replace(emailHit?.[0] ?? "", "")
      .replace(urlHit?.[0] ?? "", "")
      .replace(phoneHit?.[0] ?? "", "")
      .replace(/[|,]+/g, " ")
      .trim();
    if (remainder) leftover.push(remainder);
  }

  let name = leftover[0] ?? "";
  let role = leftover[1] ?? "";
  let company = starter.company;
  if (/kwetu\s+connect/i.test(name)) {
    company = name;
    name = staffName.trim();
    role = leftover[1] ?? "";
  } else if (leftover[1] && /kwetu\s+connect/i.test(leftover[1])) {
    company = leftover[1];
    role = leftover[2] ?? "";
  }

  return {
    ...starter,
    closing: closing || starter.closing,
    name: name || starter.name,
    role,
    company,
    phone,
    email: email || starter.email,
    website: website || starter.website,
  };
}
