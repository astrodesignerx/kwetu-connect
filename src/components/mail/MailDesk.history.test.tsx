// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MailDesk from "./MailDesk";
import { mailAct, mailDrafts, mailFolders, mailList, mailStatus, mailThread, type MessageRow, type ThreadMessage } from "@/app/mail/actions";
import { mailFollowUps, mailWaiting, mailWorkspace } from "@/app/mail/kca-actions";
import { readMailHref } from "./mail-url";

vi.mock("@/app/mail/actions", () => ({
  mailAct:vi.fn(), mailBootstrap:undefined, mailDeleteDraft:vi.fn(), mailDrafts:vi.fn(), mailFolders:vi.fn(), mailList:vi.fn(), mailMove:vi.fn(), mailSaveDraft:vi.fn(), mailStatus:vi.fn(), mailThread:vi.fn(), mailUndoMove:vi.fn(),
}));
vi.mock("@/app/mail/kca-actions", () => ({
  mailAssigned:vi.fn(), mailBriefing:undefined, mailDone:vi.fn(), mailSnoozed:vi.fn(), mailFollowUps:vi.fn(), mailRemind:vi.fn(), mailSavePersonalSignature:vi.fn(), mailSaveSignature:vi.fn(), mailSignatureSettings:vi.fn(), mailSnooze:vi.fn(), mailTagBooking:vi.fn(), mailUndoDone:vi.fn(), mailWaiting:vi.fn(), mailWorkspace:vi.fn(),
}));
vi.mock("@/app/manage/auth-actions", () => ({ signOut:vi.fn(), signOutOfMail:vi.fn() }));

const row = (subject:string, uid:number):MessageRow => ({subject, uid, mailbox:"INBOX", from:{name:"Ada", address:"ada@example.test"}, to:[],
  date:null, seen:true, flagged:false, answered:false, hasAttachments:false, messageId:null, thread:1});
const thread = (r:MessageRow):ThreadMessage => ({...r, from:[r.from], to:[], cc:[], text:"Hello", html:null, references:[], inReplyTo:null, attachments:[]});
const accounts = ["one", "two"].map((id)=>({id, email:id+"@example.test", label:id}));
const here = () => window.location.pathname + window.location.search;
const setUrl = (url:string) => (window as unknown as {happyDOM:{setURL:(url:string)=>void}}).happyDOM.setURL(url);
let root:Root;
let host:HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  setUrl("http://desk.test/mail");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  vi.mocked(mailWorkspace).mockResolvedValue({ok:false, error:"Directory unavailable"});
  vi.mocked(mailFolders).mockResolvedValue({ok:true, data:{boxes:[{path:"INBOX", name:"Inbox", special:"inbox"}], unread:0}});
  vi.mocked(mailWaiting).mockResolvedValue({ok:true, data:{items:[], partial:false, errors:[]}});
  vi.mocked(mailFollowUps).mockResolvedValue({ok:true, data:{items:[], partial:false, errors:[]}});
  vi.mocked(mailDrafts).mockResolvedValue({ok:true, data:[]});
  vi.mocked(mailStatus).mockResolvedValue({ok:true, data:[]});
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[row("Kisumu screen", 1), row("Deposit paid", 2)], total:2}});
  vi.mocked(mailThread).mockImplementation(async (_id, _box, uid) => ({ok:true, data:[thread(row(uid===1 ? "Kisumu screen" : "Deposit paid", uid))]}));
});
afterEach(async () => {
  await act(async ()=>root.unmount());
  host.remove();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const subject = () => host.querySelector("#mail-subject")?.textContent ?? null;
const openRow = async (title:string) => {
  const button = Array.from(host.querySelectorAll<HTMLButtonElement>(".row-main")).find((b)=>b.textContent?.includes(title));
  await act(async ()=>button!.click());
};
const goBack = async (href:string) => {
  await act(async ()=>{
    setUrl("http://desk.test" + href);
    window.dispatchEvent(new PopStateEvent("popstate", {state:{}}));
  });
};

it("gives an opened conversation its own address and Back closes it", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  const before = window.history.length;
  await openRow("Kisumu screen");
  expect(here()).toBe("/mail?in=INBOX&uid=1");
  expect(window.history.length).toBe(before + 1);
  expect(subject()).toBe("Kisumu screen");
  await goBack("/mail");
  expect(subject()).toBeNull();
  expect(here()).toBe("/mail");
});

it("steps between conversations and changes the filter without adding Back steps", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await openRow("Kisumu screen");
  const after = window.history.length;
  await openRow("Deposit paid");
  expect(here()).toBe("/mail?in=INBOX&uid=2");
  const unread = Array.from(host.querySelectorAll<HTMLButtonElement>(".filters button")).find((b)=>b.textContent==="Unread");
  await act(async ()=>unread!.click());
  expect(here()).toBe("/mail?filter=unread&in=INBOX&uid=2");
  expect(window.history.length).toBe(after);
});

it("records a view change and Back returns to the previous view", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  const sent = Array.from(host.querySelectorAll<HTMLButtonElement>(".rail-item")).find((b)=>b.textContent==="Sent");
  await act(async ()=>sent!.click());
  expect(here()).toBe("/mail?view=sent");
  await goBack("/mail");
  expect(host.querySelector(".list-title h1")?.textContent).toBe("Inbox");
});

it("closes with a real Back step when the list is the step before", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await openRow("Kisumu screen");
  const back = vi.spyOn(window.history, "back").mockImplementation(()=>{});
  await act(async ()=>host.querySelector<HTMLButtonElement>('[aria-label="Back to the list"]')!.click());
  expect(back).toHaveBeenCalledOnce();
});

it("reopens the conversation named in the address after a reload", async () => {
  const at = readMailHref(new URLSearchParams("in=INBOX&uid=2"), ["one", "two"]);
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialLocation={at}/>));
  expect(subject()).toBe("Deposit paid");
  expect(here()).toBe("/mail?in=INBOX&uid=2");
});

it("fetches a conversation by its number when the list does not have it", async () => {
  const at = readMailHref(new URLSearchParams("in=INBOX&uid=9"), ["one", "two"]);
  vi.mocked(mailThread).mockImplementation(async (_id, _box, uid) => ({ok:true, data:[thread(row("Older booking", uid))]}));
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialLocation={at}/>));
  expect(mailThread).toHaveBeenNthCalledWith(1, "one", "INBOX", 9, "");
  expect(mailThread).toHaveBeenLastCalledWith("one", "INBOX", 9, "Older booking");
  expect(subject()).toBe("Older booking");
});

it("says so and drops the conversation from the address when it has gone", async () => {
  const at = readMailHref(new URLSearchParams("in=INBOX&uid=9"), ["one", "two"]);
  vi.mocked(mailThread).mockResolvedValue({ok:true, data:[]});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialLocation={at}/>));
  expect(host.querySelector(".toast")?.textContent).toContain("no longer here");
  expect(here()).toBe("/mail");
});

const pause = (ms:number) => act(async ()=>{ await new Promise((r)=>setTimeout(r, ms)); });
const threadCalls = (uid:number, peek?:boolean) => vi.mocked(mailThread).mock.calls.filter((c)=>c[2]===uid && (peek===undefined || !!c[4]===peek)).length;

it("reads the next conversation ahead without marking it read, then opens it at once", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await openRow("Kisumu screen");
  await pause(700);
  expect(threadCalls(2, true)).toBe(1);
  await act(async ()=>{ window.dispatchEvent(new KeyboardEvent("keydown", {key:"j"})); });
  expect(subject()).toBe("Deposit paid");
  expect(threadCalls(2, false)).toBe(0);
});

it("marks a conversation read when it opens from memory unread", async () => {
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[row("Kisumu screen", 1), {...row("Deposit paid", 2), seen:false}], total:2}});
  vi.mocked(mailAct).mockResolvedValue({ok:true, data:true});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await openRow("Kisumu screen");
  await pause(700);
  await openRow("Deposit paid");
  expect(mailAct).toHaveBeenCalledWith("one", "INBOX", [2], "read");
  expect(threadCalls(2, false)).toBe(0);
});

it("stays put when K is pressed on the first conversation", async () => {
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await openRow("Kisumu screen");
  await act(async ()=>{ window.dispatchEvent(new KeyboardEvent("keydown", {key:"k"})); });
  expect(threadCalls(1)).toBe(1);
  expect(subject()).toBe("Kisumu screen");
});
