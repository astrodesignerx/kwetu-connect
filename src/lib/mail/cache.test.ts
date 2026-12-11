import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageRow } from "@/app/mail/actions";
import { saveAccount } from "./accounts";
import {
  patchCachedFlags,
  readCachedBootstrap,
  readCachedBriefing,
  removeCachedMessages,
  syncAccountCache,
  writeFolderSnapshot,
} from "./cache";
import type { MailboxInfo } from "./client";
import type { ThreadMeta } from "./kca-data";

const boxes: MailboxInfo[] = [
  { path: "INBOX", name: "INBOX", special: "inbox" },
  { path: "INBOX.Sent", name: "Sent", special: "sent" },
  { path: "INBOX.Trash", name: "Bin", special: "trash" },
];

const msg = (uid: number, overrides: Partial<MessageRow> = {}): MessageRow => ({
  uid,
  mailbox: "INBOX",
  from: { name: "Ada", address: "ada@client.test" },
  to: [{ name: "Sales", address: "sales@kwetuconnectads.co.ke" }],
  cc: [],
  subject: `Eldoret billboard ${uid}`,
  snippet: `Snippet for message ${uid}`,
  date: `2026-12-${String(10 + uid).padStart(2, "0")}T08:00:00.000Z`,
  seen: false,
  flagged: false,
  answered: false,
  hasAttachments: false,
  messageId: `<${uid}@client.test>`,
  thread: 1,
  ...overrides,
});

let accountId: string;
const email = "sales@kwetuconnectads.co.ke";

beforeEach(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const account = await saveAccount("staff@kwetuconnectads.co.ke", {
    email,
    label: "Sales",
    username: email,
    password_enc: "enc:v1:test",
    imap_host: "mail.example.test",
    imap_port: 993,
    imap_secure: true,
    smtp_host: "mail.example.test",
    smtp_port: 465,
    smtp_secure: true,
  });
  accountId = account.id;
});

afterEach(() => {
  const g = globalThis as { kcaMailCache?: { folders: Map<string, unknown>; messages: Map<string, unknown> } };
  g.kcaMailCache?.folders.clear();
  g.kcaMailCache?.messages.clear();
  vi.unstubAllEnvs();
});

describe("Tier 2 Supabase mail header cache", () => {
  it("writes snapshots, prunes missing top UIDs, and supports offline search/starred/unread filters", async () => {
    const one = msg(10, { subject: "Quote Alpha", seen: true, flagged: true });
    const two = msg(11, { subject: "Re: Quote Alpha", snippet: "Confirming Kisumu Ndogo", flagged: false });
    const three = msg(12, { subject: "Artwork check", seen: false, flagged: true });

    await writeFolderSnapshot(accountId, boxes, 2, "INBOX", [three, two, one], 3, { pruneWindow: true });

    // Window update with uid 12 removed should prune uid 12 from top window.
    await writeFolderSnapshot(accountId, boxes, 1, "INBOX", [two, one], 2, { pruneWindow: true });

    const all = await readCachedBootstrap(accountId, email, "inbox", {}, 40);
    expect(all?.items.map((r) => r.uid)).toEqual([11, 10]);
    expect(all?.items[0]?.thread).toBe(2);
    expect(all?.total).toBe(2);

    const unread = await readCachedBootstrap(accountId, email, "inbox", { unread: true }, 40);
    expect(unread?.items.map((r) => r.uid)).toEqual([11]);

    const searched = await readCachedBootstrap(accountId, email, "inbox", { text: "kisumu ndogo" }, 40);
    expect(searched?.items.map((r) => r.uid)).toEqual([11]);

    const starred = await readCachedBootstrap(accountId, email, "starred", {}, 40);
    expect(starred?.items.map((r) => r.uid)).toEqual([10]);
  });

  it("performs incremental delta sync over IMAP and purges stale rows when UIDValidity rotates", async () => {
    const fetchCalls: { range: string; fields: string[] }[] = [];
    let uidValidity = "100";
    let folderUids = [1, 2];

    const fakeClient = {
      list: async () => [
        { path: "INBOX", name: "INBOX", flags: new Set<string>(), specialUse: "" },
        { path: "INBOX.Sent", name: "Sent", flags: new Set<string>(), specialUse: "\\Sent" },
      ],
      status: async () => ({ unseen: 1, messages: folderUids.length, uidValidity }),
      getMailboxLock: async () => ({ release: () => undefined }),
      search: async () => [...folderUids],
      fetch: async function* (range: string, fields: Record<string, unknown>) {
        const keys = Object.keys(fields).sort();
        fetchCalls.push({ range, fields: keys });
        for (const uid of range.split(",").map(Number).filter(Boolean)) {
          yield {
            uid,
            flags: new Set(uid === 1 ? ["\\Seen"] : []),
            internalDate: new Date("2026-12-10T09:00:00Z"),
            envelope: {
              subject: `Thread ${uid}`,
              from: [{ name: "Client", address: "c@client.test" }],
              to: [{ name: "Sales", address: email }],
              date: new Date("2026-12-10T09:00:00Z"),
              messageId: `<${uid}@c.test>`,
            },
            bodyStructure: {},
            source: Buffer.from(`From: Client <c@client.test>\r\nSubject: Thread ${uid}\r\n\r\nBody ${uid}`),
          };
        }
      },
    };

    const first = await syncAccountCache({ id: accountId, email }, fakeClient as never, { includeSent: false });
    expect(first.unread).toBe(1);
    expect(fetchCalls).toEqual([{ range: "1,2", fields: ["bodyStructure", "envelope", "flags", "internalDate", "source", "uid"] }]);

    // Second run with uid 3 added should ONLY fetch source/envelope for uid 3, and lightweight flags for [1,2].
    fetchCalls.length = 0;
    folderUids = [2, 3];
    const second = await syncAccountCache({ id: accountId, email }, fakeClient as never, { includeSent: false });
    expect(second.total).toBe(2);
    expect(fetchCalls).toEqual([
      { range: "2", fields: ["flags", "uid"] },
      { range: "3", fields: ["bodyStructure", "envelope", "flags", "internalDate", "source", "uid"] },
    ]);
    const afterDelta = await readCachedBootstrap(accountId, email, "inbox", {}, 40);
    expect(afterDelta?.items.map((r) => r.uid)).toEqual([3, 2]);

    // Rotating UIDValidity resets old cached rows before syncing.
    fetchCalls.length = 0;
    uidValidity = "200";
    folderUids = [10];
    await syncAccountCache({ id: accountId, email }, fakeClient as never, { includeSent: false });
    const afterRotate = await readCachedBootstrap(accountId, email, "inbox", {}, 40);
    expect(afterRotate?.items.map((r) => r.uid)).toEqual([10]);
  });

  it("computes Waiting on you and No reply yet queues from cache and applies flag mutations", async () => {
    const incoming = msg(5, { subject: "Booking dates", answered: false });
    await writeFolderSnapshot(accountId, boxes, 1, "INBOX", [incoming], 1, { pruneWindow: true });

    const sentFollowUp = msg(8, {
      mailbox: "INBOX.Sent",
      from: { name: "Sales", address: email },
      to: [{ name: "Brian", address: "brian@client.test" }],
      subject: "Follow up proposal",
      date: "2026-12-09T07:00:00.000Z",
    });
    await writeFolderSnapshot(accountId, boxes, null, "INBOX.Sent", [sentFollowUp], 1);

    const meta: ThreadMeta[] = [
      {
        mailbox_id: accountId,
        thread_key: "follow up proposal | brian@client.test",
        assigned_email: null,
        remind_at: "2020-01-01T00:00:00.000Z",
        remind_since: "2020-01-01T00:00:00.000Z",
        updated_at: "2026-12-09T07:00:00.000Z",
      },
    ];

    const briefing = await readCachedBriefing([{ id: accountId, email }], new Map([[accountId, meta]]));
    expect(briefing?.waiting.items.map((r) => r.uid)).toEqual([5]);
    expect(briefing?.followUps.items.map((r) => r.uid)).toEqual([8]);

    await patchCachedFlags(accountId, "INBOX", [5], { answered: true, seen: true });
    const updated = await readCachedBriefing([{ id: accountId, email }], new Map([[accountId, meta]]));
    expect(updated?.waiting.items).toEqual([]);

    await removeCachedMessages(accountId, "INBOX", [5]);
    const postDelete = await readCachedBootstrap(accountId, email, "inbox", {}, 40);
    expect(postDelete?.items).toEqual([]);
    expect(await readCachedBriefing([{ id: randomUUID(), email: "other@test" }], new Map())).toBeNull();
  });
});
