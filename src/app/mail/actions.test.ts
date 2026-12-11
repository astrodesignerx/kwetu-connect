import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";

const mocks = vi.hoisted(() => ({
  staff: { email: "amina@example.test" },
  testImap: vi.fn(), verifySmtp: vi.fn(), sendMail: vi.fn(), detect: vi.fn(),
  imap: null as null | Record<string, unknown>,
}));
vi.mock("@/lib/auth/server", () => ({ requireStaff: async () => mocks.staff }));
vi.mock("@/lib/mail/autoconfig", async (original) => ({ ...await original<typeof import("@/lib/mail/autoconfig")>(), detectMailbox: mocks.detect }));
vi.mock("@/lib/mail/client", async (original) => {
  const real = await original<typeof import("@/lib/mail/client")>();
  return {
    ...real,
    testImap: mocks.testImap,
    verifySmtp: mocks.verifySmtp,
    transporter: () => ({ sendMail: mocks.sendMail }),
    withImap: async (_account: unknown, fn: (c: unknown) => unknown) => fn(mocks.imap),
  };
});

import { connectMailbox, disconnectMailbox, mailAct, mailBootstrap, mailList, mailSend, mailThread, myMailboxes } from "./actions";
import { saveAccount } from "@/lib/mail/accounts";
import { extractSnippet } from "@/lib/mail/client";
import { saveDraft } from "@/lib/mail/drafts";
import { encryptSecret } from "@/lib/mail/crypto";

const servers = { imap_host: "mail.example.test", imap_port: 993, imap_secure: true, smtp_host: "mail.example.test", smtp_port: 465, smtp_secure: true, username: "sales@example.test" };
const boxes = [
  { path: "INBOX", name: "INBOX", flags: new Set(), specialUse: "" },
  { path: "INBOX.Sent", name: "Sent", flags: new Set(), specialUse: "\\Sent" },
  { path: "INBOX.Archive", name: "Archive", flags: new Set(), specialUse: "\\Archive" },
  { path: "INBOX.Trash", name: "Trash", flags: new Set(), specialUse: "\\Trash" },
];
function fakeImap(messages: { uid: number; subject: string; seen?: boolean }[] = []) {
  const calls: unknown[][] = [];
  const imap = {
    calls,
    mailbox: { exists: messages.length },
    list: async () => { calls.push(["list"]); return boxes; },
    status: async () => ({ unseen: 1 }),
    getMailboxLock: async (path: string) => { calls.push(["lock", path]); return { release: () => undefined }; },
    search: async (q: unknown) => { calls.push(["search", q]); return messages.map((m) => m.uid); },
    fetch: async function* (range: string, fields: unknown, options: {uid:boolean}) {
      calls.push(["fetch", range, Object.keys((fields as Record<string, unknown>) ?? {}).sort()]);
      const requested = options.uid ? new Set(range.split(",").map(Number)) : null;
      for (const m of messages.filter((m) => !requested || requested.has(m.uid))) yield {
        uid: m.uid, flags: new Set(m.seen ? ["\\Seen"] : []), internalDate: new Date("2026-11-17T06:00:00Z"),
        envelope: { subject: m.subject, from: [{ name: "Brian", address: "brian@client.test" }], to: [{ name: "", address: "sales@example.test" }], date: new Date("2026-11-17T06:00:00Z"), messageId: `<${m.uid}@client.test>` },
        bodyStructure: {}, source: Buffer.from(`From: Brian <brian@client.test>\r\nSubject: ${m.subject}\r\nMessage-ID: <${m.uid}@client.test>\r\n\r\nHello ${m.uid}`),
      };
    },
    messageFlagsAdd: async (...a: unknown[]) => { calls.push(["flag", ...a]); },
    messageFlagsRemove: async (...a: unknown[]) => { calls.push(["unflag", ...a]); },
    messageMove: async (...a: unknown[]) => { calls.push(["move", ...a]); },
    append: async (...a: unknown[]) => { calls.push(["append", a[0]]); },
  };
  mocks.imap = imap;
  return imap;
}
async function connected(owner = "amina@example.test") {
  return saveAccount(owner, { ...servers, email: "sales@example.test", label: "sales@example.test", password_enc: encryptSecret("pw") });
}

beforeEach(() => {
  vi.stubEnv("MAIL_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  mocks.staff = { email: "amina@example.test" };
  mocks.detect.mockResolvedValue({ label: "x", imap: ["mail.example.test", 993, true], smtp: ["mail.example.test", 465, true] });
  mocks.testImap.mockResolvedValue(undefined);
  mocks.verifySmtp.mockResolvedValue(undefined);
  mocks.sendMail.mockResolvedValue({});
});
afterEach(async () => {
  for (const owner of ["amina@example.test", "brian@example.test"]) {
    mocks.staff = { email: owner };
    const mine = await myMailboxes();
    if (mine.ok) for (const a of mine.data) await disconnectMailbox(a.id);
  }
  vi.clearAllMocks(); vi.unstubAllEnvs();
});

describe("connecting a mailbox", () => {
  it("checks reading and sending before saving, and stores the password encrypted", async () => {
    const result = await connectMailbox({ email: " Sales@Example.test ", password: "webmail-pass" });
    expect(result).toMatchObject({ ok: true, data: { email: "sales@example.test" } });
    expect(mocks.testImap).toHaveBeenCalledWith(expect.objectContaining({ imap_host: "webmail.example.test", username: "sales@example.test" }), "webmail-pass");
    expect(mocks.verifySmtp).toHaveBeenCalled();
    expect(await myMailboxes()).toMatchObject({ ok: true, data: [{ email: "sales@example.test" }] });
  });

  it("saves nothing when the sign-in or sending fails, and says why in plain words", async () => {
    mocks.testImap.mockRejectedValueOnce(Object.assign(new Error("NO [AUTHENTICATIONFAILED]"), { authenticationFailed: true }));
    expect(await connectMailbox({ email: "sales@example.test", password: "wrong" })).toEqual({ ok: false, error: "IMAP sign-in failed. The mailbox did not accept the sign-in. Check the address and password. Open Server settings to check the incoming server." });
    mocks.verifySmtp.mockRejectedValue(new Error("ETIMEDOUT"));
    expect(await connectMailbox({ email: "sales@example.test", password: "pw" })).toMatchObject({ ok: false, error: expect.stringMatching(/^SMTP sign-in failed. Reading mail works, but sending does not/) });
    expect(await myMailboxes()).toEqual({ ok: true, data: [] });
  });

  it("refuses bad input and unknown servers", async () => {
    expect(await connectMailbox({ email: "not-an-address", password: "x" })).toMatchObject({ ok: false, error: "Enter a valid email address." });
    expect(await connectMailbox({ email: "a@example.test", password: "" })).toMatchObject({ ok: false, error: "Enter the mailbox password." });
    expect(await connectMailbox({ email: "a@example.test", password: "x", imapHost: "bad host;", smtpHost: "mail.example.test" })).toMatchObject({ ok: false });
    mocks.detect.mockResolvedValueOnce({ label: "example.test" });
    mocks.testImap.mockRejectedValue(new Error("ENOTFOUND"));
    expect(await connectMailbox({ email: "a@example.test", password: "x" })).toMatchObject({ ok: false, error: expect.stringMatching(/Server settings/) });
    expect(mocks.testImap).toHaveBeenCalledTimes(2);
  });
});

describe("reading and acting on mail", () => {
  it("never opens another person's mailbox", async () => {
    const mine = await connected("amina@example.test");
    fakeImap([{ uid: 1, subject: "Hello" }]);
    mocks.staff = { email: "brian@example.test" };
    expect(await mailList(mine.id, "INBOX")).toEqual({ ok: false, error: "That mailbox is not connected." });
    expect(await mailAct(mine.id, "INBOX", [1], "archive")).toEqual({ ok: false, error: "That mailbox is not connected." });
    expect(await mailSend({ accountId: mine.id, to: ["x@client.test"], subject: "s", html: "<p>h</p>" })).toEqual({ ok: false, error: "That mailbox is not connected." });
  });

  it("lists a folder newest first and counts messages that share a subject", async () => {
    const account = await connected();
    fakeImap([{ uid: 3, subject: "Quote" }, { uid: 5, subject: "Re: Quote", seen: true }, { uid: 4, subject: "Other" }]);
    const result = await mailList(account.id, "INBOX");
    if (!result.ok) throw new Error(result.error);
    expect(result.data.items.map((m) => [m.uid, m.thread, m.seen])).toEqual([[5, 2, true], [4, 1, false], [3, 2, false]]);
    expect(result.data.total).toBe(3);
  });

  it("opens a conversation with the replies in Sent and marks the opened message read", async () => {
    const account = await connected();
    const imap = fakeImap([{ uid: 9, subject: "Quote" }]);
    const result = await mailThread(account.id, "INBOX", 9, "Quote");
    if (!result.ok) throw new Error(result.error);
    expect(result.data.map((m) => m.mailbox)).toEqual(["INBOX", "INBOX.Sent"]);
    expect(imap.calls).toContainEqual(["flag", "9", ["\\Seen"], { uid: true }]);
  });

  it("keeps the opened message in a bounded thread with many newer replies", async () => {
    const account = await connected();
    const imap = fakeImap(Array.from({length:20}, (_,i)=>({uid:i+1, subject:"Quote"})));
    const result = await mailThread(account.id, "INBOX", 1, "Quote", false, "INBOX.Sent");
    if (!result.ok) throw new Error(result.error);
    const inbox = result.data.filter((m)=>m.mailbox==="INBOX");
    expect(inbox).toHaveLength(12);
    expect(inbox.map((m)=>m.uid)).toEqual([1, ...Array.from({length:11}, (_,i)=>10+i)]);
    // Passing known sentPath skips extra list() calls and source fetch runs only for kept UIDs.
    expect(imap.calls.filter((c) => c[0] === "list")).toHaveLength(0);
    const sourceFetch = imap.calls.find((c) => c[0] === "fetch" && Array.isArray(c[2]) && (c[2] as string[]).includes("source"));
    expect(String(sourceFetch?.[1]).split(",")).toHaveLength(12);
    expect(await mailThread(account.id, "INBOX", 99, "Quote")).toMatchObject({ok:false, error:"That message is no longer there."});
  });

  it("bootstraps folders, unread count and first inbox page in one connection", async () => {
    const account = await connected();
    const imap = fakeImap([{ uid: 2, subject: "Eldoret billboard" }, { uid: 1, subject: "Earlier", seen: true }]);
    const result = await mailBootstrap(account.id, "inbox");
    if (!result.ok) throw new Error(result.error);
    expect(result.data.unread).toBe(1);
    expect(result.data.folder).toBe("INBOX");
    expect(result.data.boxes.map((b) => b.path)).toContain("INBOX");
    expect(result.data.items.map((m) => [m.uid, m.snippet])).toEqual([[2, "Hello 2"], [1, "Hello 1"]]);
    expect(imap.calls.filter((c) => c[0] === "lock")).toEqual([["lock", "INBOX"]]);
  });

  it("extracts snippets synchronously across plain, multipart, quoted-printable, base64 and html emails", () => {
    expect(extractSnippet(Buffer.from("Subject: Hi\r\n\r\nPlain text body"))).toBe("Plain text body");
    expect(extractSnippet(Buffer.from(
      'Content-Type: multipart/alternative; boundary="b1"\r\n\r\n--b1\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nWe=E2=80=99d like to =\r\nbook soon.\r\n--b1\r\nContent-Type: text/html\r\n\r\n<p>HTML</p>\r\n--b1--',
    ))).toBe("We’d like to book soon.");
    const b64 = Buffer.from("Hello from base64!", "utf8").toString("base64");
    expect(extractSnippet(Buffer.from(`Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64}`))).toBe("Hello from base64!");
    expect(extractSnippet(Buffer.from("Content-Type: text/html; charset=utf-8\r\n\r\n<style>p{color:red}</style><p>Hello &amp; welcome!</p>"))).toBe("Hello & welcome!");
  });

  it("moves to the folder with that job, and refuses actions and folders it does not know", async () => {
    const account = await connected();
    const imap = fakeImap();
    expect(await mailAct(account.id, "INBOX", [2, 3], "archive")).toEqual({ ok: true, data: true });
    expect(imap.calls).toContainEqual(["move", "2,3", "INBOX.Archive", { uid: true }]);
    expect(await mailAct(account.id, "INBOX", [2], "delete" as never)).toMatchObject({ ok: false });
    expect(await mailAct(account.id, "INBOX\r\nA1 LOGOUT", [2], "read")).toMatchObject({ ok: false, error: "Choose a folder." });
    expect(await mailAct(account.id, "INBOX", [0], "read")).toMatchObject({ ok: false });
  });
});

describe("sending", () => {
  it("sends, files a copy in Sent and marks the original answered", async () => {
    const account = await connected();
    const imap = fakeImap();
    const draft = await saveDraft(mocks.staff.email, randomUUID(), account.id, 0, { title: "Reply", to: "brian@client.test", cc: "", subject: "Re: Quote", body: "Thanks", uploadIds: [] });
    const result = await mailSend({ draftId: draft.id, expectedVersion: draft.row_version, accountId: account.id, to: ["brian@client.test"], subject: "Re: Quote", html: "<p>Thanks</p>", inReplyTo: "<9@client.test>", references: ["<9@client.test>"], answers: { mailbox: "INBOX", uid: 9 } });
    expect(result).toEqual({ ok: true, data: true });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ envelope: { from: "sales@example.test", to: ["brian@client.test"] } }));
    expect(String(mocks.sendMail.mock.calls[0][0].raw)).toMatch(/In-Reply-To: <9@client.test>/);
    expect(imap.calls).toContainEqual(["append", "INBOX.Sent"]);
    expect(imap.calls).toContainEqual(["flag", "9", ["\\Answered"], { uid: true }]);
  });

  it("refuses no recipient, bad addresses and attachments over 4 MB", async () => {
    const account = await connected();
    fakeImap();
    expect(await mailSend({ accountId: account.id, to: [], subject: "s", html: "" })).toMatchObject({ ok: false, error: "Add at least one recipient." });
    expect(await mailSend({ accountId: account.id, to: ["brian@client.test"], cc: ["nope"], subject: "s", html: "" })).toMatchObject({ ok: false, error: '"nope" is not a valid email address.' });
    const big = Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64");
    expect(await mailSend({ accountId: account.id, to: ["brian@client.test"], subject: "s", html: "", attachments: [{ filename: "big.bin", contentType: "application/octet-stream", contentBase64: big }] })).toMatchObject({ ok: false, error: "Attachments can be up to 4 MB in total." });
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
