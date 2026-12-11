import type { ImapFlow } from "imapflow";
import type { MessageRow } from "@/app/mail/actions";
import type { AccountView } from "./accounts";
import { classify, extractSnippet, hasAttachment, pathOf, type Address, type MailAccount, type MailboxInfo, type Special } from "./client";
import { filterConversations, type ConversationRow } from "./conversations";
import { mailDb, mailMemoryMode } from "./db";
import { conversationKey, partyOf } from "./kca";
import type { ThreadMeta } from "./kca-data";

export interface CachedBootstrap {
  boxes: MailboxInfo[];
  unread: number;
  folder: string;
  items: MessageRow[];
  total: number;
  syncedAt: string;
}

export interface CachedBriefing {
  waiting: { items: ConversationRow[]; partial: boolean; errors: string[] };
  followUps: { items: ConversationRow[]; partial: boolean; errors: string[] };
}

type FolderCacheRecord = {
  mailbox_id: string;
  boxes: MailboxInfo[];
  inbox_path: string;
  unread_count: number;
  inbox_total: number;
  uid_validity: string | null;
  highest_uid: number;
  synced_at: string;
};

type MessageCacheRecord = {
  mailbox_id: string;
  folder: string;
  uid: number;
  from_name: string;
  from_address: string;
  to_json: Address[];
  cc_json: Address[];
  subject: string;
  snippet: string;
  sent_at: string | null;
  seen: boolean;
  flagged: boolean;
  answered: boolean;
  has_attachments: boolean;
  message_id: string | null;
  updated_at: string;
};

type MemoryCache = {
  folders: Map<string, FolderCacheRecord>;
  messages: Map<string, MessageCacheRecord>;
};

const shared = globalThis as typeof globalThis & { kcaMailCache?: MemoryCache };
const memory = () => (shared.kcaMailCache ??= { folders: new Map(), messages: new Map() });
const msgKey = (accountId: string, folder: string, uid: number) => `${accountId}\0${folder}\0${uid}`;

function recordToRow(rec: MessageCacheRecord): MessageRow {
  return {
    uid: rec.uid,
    mailbox: rec.folder,
    from: { name: rec.from_name || "", address: rec.from_address || "" },
    to: Array.isArray(rec.to_json) ? rec.to_json : [],
    cc: Array.isArray(rec.cc_json) ? rec.cc_json : [],
    subject: rec.subject || "(no subject)",
    snippet: rec.snippet || "",
    date: rec.sent_at,
    seen: !!rec.seen,
    flagged: !!rec.flagged,
    answered: !!rec.answered,
    hasAttachments: !!rec.has_attachments,
    messageId: rec.message_id ?? null,
    thread: 1,
  };
}

function rowToRecord(accountId: string, folder: string, row: MessageRow, now: string): MessageCacheRecord {
  return {
    mailbox_id: accountId,
    folder,
    uid: row.uid,
    from_name: String(row.from?.name ?? "").slice(0, 200),
    from_address: String(row.from?.address ?? "").slice(0, 254),
    to_json: Array.isArray(row.to) ? row.to.slice(0, 50) : [],
    cc_json: Array.isArray(row.cc) ? row.cc.slice(0, 50) : [],
    subject: String(row.subject || "(no subject)").slice(0, 500),
    snippet: String(row.snippet ?? "").slice(0, 200),
    sent_at: row.date ?? null,
    seen: !!row.seen,
    flagged: !!row.flagged,
    answered: !!row.answered,
    has_attachments: !!row.hasAttachments,
    message_id: row.messageId ?? null,
    updated_at: now,
  };
}

function applyThreadCounts(items: MessageRow[], accountEmail: string): MessageRow[] {
  const counts = new Map<string, number>();
  const keyOf = (row: MessageRow) => conversationKey(row.subject, partyOf(row, accountEmail));
  for (const row of items) counts.set(keyOf(row), (counts.get(keyOf(row)) ?? 0) + 1);
  return items.map((row) => ({ ...row, thread: counts.get(keyOf(row)) ?? 1 }));
}

async function readFolderRecord(accountId: string): Promise<FolderCacheRecord | null> {
  if (mailMemoryMode()) return structuredClone(memory().folders.get(accountId) ?? null);
  try {
    const { data, error } = await mailDb().from("mail_folder_cache").select("*").eq("mailbox_id", accountId).maybeSingle();
    if (error || !data) return null;
    return data as FolderCacheRecord;
  } catch {
    return null;
  }
}

async function upsertFolderRecord(rec: FolderCacheRecord): Promise<void> {
  if (mailMemoryMode()) {
    memory().folders.set(rec.mailbox_id, structuredClone(rec));
    return;
  }
  try {
    await mailDb().from("mail_folder_cache").upsert(rec, { onConflict: "mailbox_id" });
  } catch { /* Migration 0012 optional during rollout. */ }
}

async function upsertMessageRecords(records: MessageCacheRecord[]): Promise<void> {
  if (!records.length) return;
  if (mailMemoryMode()) {
    for (const r of records) memory().messages.set(msgKey(r.mailbox_id, r.folder, r.uid), structuredClone(r));
    return;
  }
  try {
    for (let i = 0; i < records.length; i += 100) {
      await mailDb().from("mail_messages_cache").upsert(records.slice(i, i + 100), { onConflict: "mailbox_id,folder,uid" });
    }
  } catch { /* Non-fatal cache write failure. */ }
}

async function readCachedFolderMap(accountId: string, folder: string): Promise<Map<number, MessageCacheRecord>> {
  const map = new Map<number, MessageCacheRecord>();
  if (mailMemoryMode()) {
    for (const rec of memory().messages.values()) {
      if (rec.mailbox_id === accountId && rec.folder === folder) map.set(rec.uid, structuredClone(rec));
    }
    return map;
  }
  try {
    const { data, error } = await mailDb().from("mail_messages_cache").select("*").eq("mailbox_id", accountId).eq("folder", folder).order("uid", { ascending: false }).limit(300);
    if (error || !data) return map;
    for (const row of data as MessageCacheRecord[]) map.set(row.uid, row);
  } catch { /* Graceful fallback. */ }
  return map;
}

/** Removes cached entries matching folder+uids after moves/deletes. Non-throwing. */
export async function removeCachedMessages(accountId: string, folder: string, uids: number[]): Promise<void> {
  if (!uids.length) return;
  if (mailMemoryMode()) {
    for (const uid of uids) memory().messages.delete(msgKey(accountId, folder, uid));
    return;
  }
  try {
    for (let i = 0; i < uids.length; i += 200) {
      await mailDb().from("mail_messages_cache").delete().eq("mailbox_id", accountId).eq("folder", folder).in("uid", uids.slice(i, i + 200));
    }
  } catch { /* Non-fatal. */ }
}

/** Purges all cached headers for a mailbox folder (used when UIDValidity rotates or Undo moves restore). */
export async function clearFolderCache(accountId: string, folder: string): Promise<void> {
  if (mailMemoryMode()) {
    for (const [key, rec] of memory().messages) {
      if (rec.mailbox_id === accountId && rec.folder === folder) memory().messages.delete(key);
    }
    return;
  }
  try {
    await mailDb().from("mail_messages_cache").delete().eq("mailbox_id", accountId).eq("folder", folder);
  } catch { /* Non-fatal. */ }
}

/** Updates seen/flagged/answered flags in cache immediately after IMAP updates succeed. Non-throwing. */
export async function patchCachedFlags(
  accountId: string,
  folder: string,
  uids: number[],
  patch: Partial<Pick<MessageRow, "seen" | "flagged" | "answered">>,
): Promise<void> {
  if (!uids.length) return;
  const now = new Date().toISOString();
  if (mailMemoryMode()) {
    for (const uid of uids) {
      const existing = memory().messages.get(msgKey(accountId, folder, uid));
      if (existing) memory().messages.set(msgKey(accountId, folder, uid), { ...existing, ...patch, updated_at: now });
    }
    return;
  }
  try {
    await mailDb().from("mail_messages_cache").update({ ...patch, updated_at: now }).eq("mailbox_id", accountId).eq("folder", folder).in("uid", uids);
  } catch { /* Non-fatal. */ }
}

/** Persists a live IMAP folder page into Supabase cache and prunes missing UIDs from the fetched top window. */
export async function writeFolderSnapshot(
  accountId: string,
  boxes: MailboxInfo[] | null,
  unread: number | null,
  folder: string,
  items: MessageRow[],
  total: number,
  options?: { uidValidity?: string | null; pruneWindow?: boolean },
): Promise<void> {
  if (!folder || folder === "__starred__") return;
  const now = new Date().toISOString();
  const prev = await readFolderRecord(accountId);
  const resolvedBoxes = boxes ?? prev?.boxes ?? [];
  const inboxPath = (resolvedBoxes.length ? pathOf(resolvedBoxes, "inbox") : undefined) ?? prev?.inbox_path ?? "INBOX";
  const isInbox = folder === inboxPath;
  const topUid = items.reduce((max, r) => Math.max(max, r.uid), 0);

  if (boxes !== null || unread !== null || isInbox || prev) {
    await upsertFolderRecord({
      mailbox_id: accountId,
      boxes: resolvedBoxes,
      inbox_path: inboxPath,
      unread_count: unread ?? prev?.unread_count ?? 0,
      inbox_total: isInbox ? total : (prev?.inbox_total ?? 0),
      uid_validity: isInbox && options?.uidValidity !== undefined ? options.uidValidity : (prev?.uid_validity ?? null),
      highest_uid: isInbox ? Math.max(prev?.highest_uid ?? 0, topUid) : (prev?.highest_uid ?? 0),
      synced_at: now,
    });
  }

  if (options?.pruneWindow) {
    if (!items.length && total === 0) {
      await clearFolderCache(accountId, folder);
    } else if (items.length) {
      const minUid = items.reduce((min, r) => Math.min(min, r.uid), items[0].uid);
      const liveUids = new Set(items.map((r) => r.uid));
      const existing = await readCachedFolderMap(accountId, folder);
      const stale: number[] = [];
      for (const uid of existing.keys()) {
        if ((items.length >= total || uid >= minUid) && !liveUids.has(uid)) stale.push(uid);
      }
      await removeCachedMessages(accountId, folder, stale);
    }
  }

  await upsertMessageRecords(items.map((row) => rowToRecord(accountId, folder, row, now)));
}

/**
 * Incrementally synchronises a mailbox's INBOX (and optionally Sent) cache over an open ImapFlow session.
 * Existing cached UIDs only refresh IMAP flags; full envelope/snippet fetches only run for newly arrived UIDs.
 */
export async function syncAccountCache(
  account: Pick<MailAccount, "id" | "email">,
  client: Pick<ImapFlow, "list" | "status"> & Partial<Pick<ImapFlow, "getMailboxLock" | "search" | "fetch" | "mailbox">>,
  options?: { includeSent?: boolean; maxWindow?: number },
): Promise<{ boxes: MailboxInfo[]; unread: number; inboxPath: string; total: number }> {
  const boxes = classify(await client.list());
  const inbox = pathOf(boxes, "inbox") ?? "INBOX";
  const status = await client.status(inbox, { unseen: true, messages: true, uidValidity: true });
  if (!status) throw new Error("Mailbox status unavailable");
  const unread = status.unseen ?? 0;
  const statusTotal = typeof status.messages === "number" ? status.messages : 0;
  const uidValidity = status.uidValidity != null ? String(status.uidValidity) : null;
  const now = new Date().toISOString();
  const prev = await readFolderRecord(account.id);

  if (uidValidity && prev?.uid_validity && prev.uid_validity !== uidValidity) {
    await clearFolderCache(account.id, inbox);
  }

  await upsertFolderRecord({
    mailbox_id: account.id,
    boxes,
    inbox_path: inbox,
    unread_count: unread,
    inbox_total: statusTotal,
    uid_validity: uidValidity ?? prev?.uid_validity ?? null,
    highest_uid: prev?.highest_uid ?? 0,
    synced_at: now,
  });

  if (typeof client.getMailboxLock !== "function" || typeof client.search !== "function" || typeof client.fetch !== "function") {
    return { boxes, unread, inboxPath: inbox, total: statusTotal };
  }

  const sent = options?.includeSent ? pathOf(boxes, "sent") : undefined;
  const targets = sent && sent !== inbox ? [inbox, sent] : [inbox];
  let inboxCount = statusTotal;

  for (const folder of targets) {
    try {
      const lock = await client.getMailboxLock(folder);
      try {
        const allUids = ((await client.search({ all: true }, { uid: true })) || []).sort((a, b) => a - b);
        if (folder === inbox) inboxCount = allUids.length;
        const cap = options?.maxWindow ?? (folder === inbox ? 120 : 100);
        const windowUids = allUids.slice(-cap);
        const existing = await readCachedFolderMap(account.id, folder);
        const liveSet = new Set(allUids);

        const deleted: number[] = [];
        for (const cachedUid of existing.keys()) {
          if (!liveSet.has(cachedUid)) deleted.push(cachedUid);
        }
        if (deleted.length) await removeCachedMessages(account.id, folder, deleted);

        const existingWindow = windowUids.filter((u) => existing.has(u));
        const missingWindow = windowUids.filter((u) => !existing.has(u));
        const flagUpdates: MessageCacheRecord[] = [];

        if (existingWindow.length) {
          for await (const m of client.fetch(existingWindow.join(","), { uid: true, flags: true }, { uid: true })) {
            const old = existing.get(m.uid);
            if (!old) continue;
            const seen = m.flags?.has("\\Seen") ?? false;
            const flagged = m.flags?.has("\\Flagged") ?? false;
            const answered = m.flags?.has("\\Answered") ?? false;
            if (old.seen !== seen || old.flagged !== flagged || old.answered !== answered) {
              flagUpdates.push({ ...old, seen, flagged, answered, updated_at: now });
            }
          }
        }

        const inserted: MessageCacheRecord[] = [];
        if (missingWindow.length) {
          for await (const m of client.fetch(
            missingWindow.join(","),
            { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, source: { start: 0, maxLength: 4096 } },
            { uid: true },
          )) {
            const from = m.envelope?.from?.[0];
            const date = m.envelope?.date ?? (m.internalDate ? new Date(m.internalDate) : null);
            const row: MessageRow = {
              uid: m.uid,
              mailbox: folder,
              from: { name: from?.name || "", address: from?.address || "" },
              to: (m.envelope?.to ?? []).map((a) => ({ name: a.name || "", address: a.address || "" })),
              cc: (m.envelope?.cc ?? []).map((a) => ({ name: a.name || "", address: a.address || "" })),
              subject: m.envelope?.subject || "(no subject)",
              snippet: m.source ? extractSnippet(m.source) : "",
              date: date ? new Date(date).toISOString() : null,
              seen: m.flags?.has("\\Seen") ?? false,
              flagged: m.flags?.has("\\Flagged") ?? false,
              answered: m.flags?.has("\\Answered") ?? false,
              hasAttachments: hasAttachment(m.bodyStructure as never),
              messageId: m.envelope?.messageId ?? null,
              thread: 1,
            };
            inserted.push(rowToRecord(account.id, folder, row, now));
          }
        }

        await upsertMessageRecords([...flagUpdates, ...inserted]);

        if (folder === inbox) {
          const highestUid = windowUids.length ? windowUids[windowUids.length - 1] : (prev?.highest_uid ?? 0);
          await upsertFolderRecord({
            mailbox_id: account.id,
            boxes,
            inbox_path: inbox,
            unread_count: unread,
            inbox_total: inboxCount,
            uid_validity: uidValidity ?? prev?.uid_validity ?? null,
            highest_uid: Math.max(prev?.highest_uid ?? 0, highestUid),
            synced_at: now,
          });
        }
      } finally {
        lock.release();
      }
    } catch { /* Individual folder delta-sync errors leave earlier cache rows intact. */ }
  }

  return { boxes, unread, inboxPath: inbox, total: inboxCount };
}

/** Reads cached folder + first-page headers from Supabase for instant SSR hydration. */
export async function readCachedBootstrap(
  accountId: string,
  accountEmail: string,
  preferredSpecial: Special,
  query: { text?: string; unread?: boolean; flagged?: boolean } = {},
  limit = 40,
): Promise<CachedBootstrap | null> {
  const folderRec = await readFolderRecord(accountId);
  if (!folderRec) return null;

  const boxes = Array.isArray(folderRec.boxes) ? folderRec.boxes : [];
  const inboxPath = folderRec.inbox_path || pathOf(boxes, "inbox") || "INBOX";
  const folder = preferredSpecial === "starred" ? "__starred__" : (pathOf(boxes, preferredSpecial) ?? (preferredSpecial === "inbox" ? inboxPath : ""));

  if (!folder) {
    return { boxes, unread: folderRec.unread_count, folder: "", items: [], total: 0, syncedAt: folderRec.synced_at };
  }

  let records: MessageCacheRecord[] = [];
  if (mailMemoryMode()) {
    records = [...memory().messages.values()].filter((r) => r.mailbox_id === accountId && (folder === "__starred__" ? r.flagged : r.folder === folder));
  } else {
    try {
      const q = mailDb().from("mail_messages_cache").select("*").eq("mailbox_id", accountId);
      const { data, error } = folder === "__starred__"
        ? await q.eq("flagged", true).order("sent_at", { ascending: false }).limit(200)
        : await q.eq("folder", folder).order("uid", { ascending: false }).limit(200);
      if (error) return null;
      records = (data ?? []) as MessageCacheRecord[];
    } catch {
      return null;
    }
  }

  // Only claim a cache hit on secondary folders when rows exist for that folder (Inbox is always authoritative when cached).
  if (folder !== "__starred__" && folder !== inboxPath && records.length === 0) return null;

  const excludeStarFolders = new Set(boxes.filter((b) => ["spam", "trash"].includes(b.special)).map((b) => b.path));
  const searchTerm = String(query.text ?? "").trim().toLowerCase();
  const filtered = records.filter((rec) => {
    if (folder === "__starred__" && excludeStarFolders.has(rec.folder)) return false;
    if (query.unread && rec.seen) return false;
    if (query.flagged && !rec.flagged) return false;
    if (searchTerm) {
      const hay = `${rec.subject} ${rec.from_name} ${rec.from_address} ${rec.snippet}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  if (folder === "__starred__") filtered.sort((a, b) => (b.sent_at ?? "").localeCompare(a.sent_at ?? "") || b.uid - a.uid);
  else filtered.sort((a, b) => b.uid - a.uid);

  const hasFilter = !!(query.unread || query.flagged || searchTerm || folder === "__starred__");
  const total = hasFilter ? filtered.length : Math.max(folder === inboxPath ? folderRec.inbox_total : 0, filtered.length);
  const items = applyThreadCounts(filtered.slice(0, limit).map(recordToRow), accountEmail);

  return { boxes, unread: folderRec.unread_count, folder, items, total, syncedAt: folderRec.synced_at };
}

/** Reads cached Waiting on you + No reply yet queues across all mailboxes for instant Today rendering. */
export async function readCachedBriefing(
  accounts: Pick<AccountView, "id" | "email">[],
  metaByAccount: Map<string, ThreadMeta[]>,
): Promise<CachedBriefing | null> {
  if (!accounts.length) return null;
  const now = Date.now();
  const folderRecords = await Promise.all(accounts.map((a) => readFolderRecord(a.id)));
  if (folderRecords.some((rec) => !rec)) return null;

  const waiting: ConversationRow[] = [];
  const followUps: ConversationRow[] = [];

  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[i];
    const folderRec = folderRecords[i]!;
    const boxes = Array.isArray(folderRec.boxes) ? folderRec.boxes : [];
    const inbox = folderRec.inbox_path || pathOf(boxes, "inbox") || "INBOX";
    const sent = pathOf(boxes, "sent");
    const inboxPaths = inbox === "INBOX" ? ["INBOX"] : ["INBOX", inbox];
    const folders = sent && sent !== inbox ? [inbox, sent] : [inbox];

    const folderMaps = await Promise.all(folders.map((f) => readCachedFolderMap(account.id, f)));
    const rows = folderMaps.flatMap((m) => [...m.values()].map(recordToRow));
    const meta = metaByAccount.get(account.id) ?? [];

    for (const r of filterConversations(rows, { kind: "waiting" }, account.email, inboxPaths, meta, now)) {
      waiting.push({ ...r, accountId: account.id });
    }
    for (const r of filterConversations(rows, { kind: "followup" }, account.email, inboxPaths, meta, now)) {
      followUps.push({ ...r, accountId: account.id });
    }
  }

  const byOldest = (a: ConversationRow, b: ConversationRow) => (a.date ?? "").localeCompare(b.date ?? "");
  return {
    waiting: { items: waiting.sort(byOldest), partial: false, errors: [] },
    followUps: { items: followUps.sort(byOldest), partial: false, errors: [] },
  };
}
