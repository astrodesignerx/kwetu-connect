import type { ThreadMessage } from "@/app/mail/actions";
import type { ConversationRow } from "@/lib/mail/conversations";

/**
 * Where Booking Desk is, as kept in the address bar: the view, the mailbox, the list filter and search,
 * the client being looked at and the open conversation. Back, Forward, reload and a shared link all
 * come back to the same place. Message text never goes in the address, only folder and message numbers.
 */
export type MailOpen = { accountId: string; mailbox: string; uid: number };
export type MailLocation = { view: string; accountId: string; filter: string; search: string; clientId: string; open: MailOpen | null };

const SLUG: Record<string, string> = {
  Today: "today", Inbox: "inbox", Assigned: "assigned", Snoozed: "snoozed", Drafts: "drafts", Sent: "sent", Starred: "starred",
  Clients: "clients", Templates: "templates", Archive: "archive", Spam: "spam", Bin: "bin", Mailboxes: "settings",
};
const VIEW_OF: Record<string, string> = Object.fromEntries(Object.entries(SLUG).map(([view, slug]) => [slug, view]));
const FILTERS = new Set(["all", "unread", "waiting", "starred", "snoozed"]);

/** The address for a place in the desk. The first mailbox, the Inbox and the All filter are left out. */
export function mailHref(at: MailLocation, firstAccountId: string): string {
  const p = new URLSearchParams();
  if (at.view !== "Inbox") p.set("view", SLUG[at.view] ?? "inbox");
  const box = at.open?.accountId ?? at.accountId;
  if (box && box !== firstAccountId) p.set("box", box);
  if (at.filter && at.filter !== "all") p.set("filter", at.filter);
  if (at.search) p.set("q", at.search);
  if (at.view === "Clients" && at.clientId) p.set("client", at.clientId);
  if (at.open) { p.set("in", at.open.mailbox); p.set("uid", String(at.open.uid)); }
  const query = p.toString();
  return query ? `/mail?${query}` : "/mail";
}

type Params = URLSearchParams | Record<string, string | string[] | undefined>;
const first = (params: Params, key: string) => {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
};

/** Reads an address back into a place. Anything unknown falls back to the Inbox of the first mailbox. */
export function readMailHref(params: Params, accountIds: string[], fallbackView = "Inbox"): MailLocation {
  const box = first(params, "box");
  const accountId = accountIds.includes(box) ? box : accountIds[0] ?? "";
  const slug = first(params, "view").toLowerCase();
  const view = VIEW_OF[slug] ?? (slug ? "Inbox" : fallbackView);
  const filter = first(params, "filter");
  const uid = Number(first(params, "uid"));
  const mailbox = first(params, "in").slice(0, 500);
  // A message number only means something in its own mailbox, so an unknown mailbox opens nothing.
  const boxKnown = !box || accountIds.includes(box);
  const open = boxKnown && accountId && mailbox && Number.isSafeInteger(uid) && uid > 0 && !["Today", "Clients", "Templates", "Mailboxes", "Drafts"].includes(view) ? { accountId, mailbox, uid } : null;
  return {
    view, accountId, open,
    filter: FILTERS.has(filter) ? filter : "all",
    search: first(params, "q").slice(0, 200),
    clientId: view === "Clients" ? first(params, "client").slice(0, 200) : "",
  };
}

/**
 * Whether a move gets its own Back step. Changing view or mailbox, opening or closing a conversation or a
 * client, and starting a search do. Stepping between conversations, changing the filter and clearing a
 * search replace the current step, so Back always returns to the list rather than through every email read.
 */
export function historyStep(from: MailLocation, to: MailLocation): "push" | "replace" {
  if (from.view !== to.view || (from.open?.accountId ?? from.accountId) !== (to.open?.accountId ?? to.accountId)) return "push";
  if (!!from.open !== !!to.open) return "push";
  if (to.view === "Clients" && !!from.clientId !== !!to.clientId) return "push";
  if (!from.search && to.search) return "push";
  return "replace";
}

/** A list row for a message opened straight from an address, before its conversation is in any loaded list. */
export function rowFromMessage(m: ThreadMessage, accountId: string): ConversationRow {
  return {
    accountId, uid: m.uid, mailbox: m.mailbox, subject: m.subject, date: m.date, messageId: m.messageId,
    from: m.from[0] ?? { name: "", address: "" }, to: m.to, cc: m.cc,
    seen: m.seen, flagged: m.flagged, answered: false, thread: 1,
    hasAttachments: m.attachments.some((a) => !a.inline), snippet: m.text.slice(0, 200),
  };
}
