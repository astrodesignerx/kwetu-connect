// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ThreadMessage } from "@/app/mail/actions";
import MailReader from "./MailReader";

const message: ThreadMessage = { uid: 2, mailbox: "INBOX", messageId: "<2@x>", inReplyTo: null, references: [], subject: "Eldoret screen", from: [{ name: "Brian", address: "brian@client.test" }], to: [{ name: "", address: "sales@example.test" }], cc: [], date: "2026-11-17T12:00:00Z", html: null, text: "Hello", attachments: [], seen: true, flagged: false };
const people = [{ name: "Rose Chebet", email: "rose@example.test" }, { name: "Demo Staff", email: "me@example.test" }];
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const more = () => host.querySelector<HTMLDetailsElement>(".tb-more-btn")!.closest("details")!;
const items = () => Array.from(more().querySelectorAll<HTMLButtonElement>(".menu button")).map((b) => b.textContent?.trim());
const press = async (label: string) => {
  const button = Array.from(more().querySelectorAll<HTMLButtonElement>(".menu button")).find((b) => b.textContent?.trim().startsWith(label));
  await act(async () => button!.click());
};

it("gives phones Star, Snooze, Assign and client details inside More, with Snooze and Assign opening in place", async () => {
  const onSnooze = vi.fn(), onAssign = vi.fn(), onInspector = vi.fn();
  await act(async () => root.render(<MailReader accountId="a" special="inbox" messages={[message]} loading={false} error={null} flagged={false}
    onAct={() => undefined} onReply={() => undefined} onBack={() => undefined} onRetry={() => undefined}
    onSnooze={onSnooze} onAssign={onAssign} people={people} assignedEmail="rose@example.test" me="me@example.test" onInspector={onInspector} />));
  // The phone group is in the menu; CSS shows it only on narrow screens, where the toolbar hides these buttons.
  expect(more().querySelector(".tb-phone")).not.toBeNull();
  expect(items()).toEqual(expect.arrayContaining(["StarS", "Snooze", "Assigned to Rose", "Client and booking"]));

  more().open = true;
  await press("Snooze");
  expect(items()[0]).toBe("More actions");
  expect(more().textContent).toContain("Snooze until");
  expect(items()).not.toContain("Reply allA");
  await press("Tomorrow morning");
  expect(onSnooze).toHaveBeenCalledOnce();
  expect(more().open).toBe(false);

  // Closing the menu puts its own list back for next time.
  await act(async () => { more().dispatchEvent(new Event("toggle")); });
  expect(items()).toContain("Reply allA");

  await press("Assigned to Rose");
  await press("More actions");
  expect(items()).toContain("Reply allA");
  await press("Assigned to Rose");
  await press("Demo Staff");
  expect(onAssign).toHaveBeenCalledWith("me@example.test");
});

it("leaves Snooze out of More where the toolbar has none to offer", async () => {
  await act(async () => root.render(<MailReader accountId="a" special="sent" messages={[message]} loading={false} error={null} flagged
    onAct={() => undefined} onReply={() => undefined} onBack={() => undefined} onRetry={() => undefined} onSnooze={() => undefined} />));
  expect(items()).toContain("Remove starS");
  expect(items().some((t) => t?.startsWith("Snooze"))).toBe(false);
  expect(items().some((t) => t?.startsWith("Assign"))).toBe(false);
});
