import { describe, expect, it } from "vitest";
import { historyStep, mailHref, readMailHref, type MailLocation } from "./mail-url";

const inbox: MailLocation = { view: "Inbox", accountId: "one", filter: "all", search: "", clientId: "", open: null };
const read = (href: string) => readMailHref(new URL(href, "http://desk.test").searchParams, ["one", "two"]);

describe("mail addresses", () => {
  it("leaves the defaults out", () => {
    expect(mailHref(inbox, "one")).toBe("/mail");
    expect(read("/mail")).toEqual(inbox);
  });

  it("round-trips a view, mailbox, filter, search and open conversation", () => {
    const at: MailLocation = { view: "Sent", accountId: "two", filter: "unread", search: "Amina", clientId: "", open: { accountId: "two", mailbox: "[Gmail]/Sent Mail", uid: 42 } };
    const href = mailHref(at, "one");
    expect(href).toBe("/mail?view=sent&box=two&filter=unread&q=Amina&in=%5BGmail%5D%2FSent+Mail&uid=42");
    expect(read(href)).toEqual(at);
  });

  it("keeps the client only in the Clients view and calls Settings by its own name", () => {
    expect(mailHref({ ...inbox, view: "Clients", clientId: "c1" }, "one")).toBe("/mail?view=clients&client=c1");
    expect(mailHref({ ...inbox, view: "Mailboxes" }, "one")).toBe("/mail?view=settings");
    expect(read("/mail?view=inbox&client=c1").clientId).toBe("");
  });

  it("opens nothing for an unknown mailbox, a bad number or a view without conversations", () => {
    expect(read("/mail?box=gone&in=INBOX&uid=3")).toMatchObject({ accountId: "one", open: null });
    expect(read("/mail?in=INBOX&uid=-3").open).toBeNull();
    expect(read("/mail?in=INBOX&uid=abc").open).toBeNull();
    expect(read("/mail?view=today&in=INBOX&uid=3").open).toBeNull();
    expect(read("/mail?view=nonsense&filter=everything")).toMatchObject({ view: "Inbox", filter: "all" });
  });

  it("gives opening, closing and moving their own Back step, and replaces the rest", () => {
    const open = { ...inbox, open: { accountId: "one", mailbox: "INBOX", uid: 1 } };
    expect(historyStep(inbox, open)).toBe("push");
    expect(historyStep(open, inbox)).toBe("push");
    expect(historyStep(open, { ...open, open: { accountId: "one", mailbox: "INBOX", uid: 2 } })).toBe("replace");
    expect(historyStep(inbox, { ...inbox, view: "Sent" })).toBe("push");
    expect(historyStep(inbox, { ...inbox, accountId: "two" })).toBe("push");
    expect(historyStep(inbox, { ...inbox, filter: "unread" })).toBe("replace");
    expect(historyStep(inbox, { ...inbox, search: "kisumu" })).toBe("push");
    expect(historyStep({ ...inbox, search: "kisumu" }, inbox)).toBe("replace");
    const clients = { ...inbox, view: "Clients" };
    expect(historyStep(clients, { ...clients, clientId: "c1" })).toBe("push");
    expect(historyStep({ ...clients, clientId: "c1" }, { ...clients, clientId: "c2" })).toBe("replace");
  });
});
