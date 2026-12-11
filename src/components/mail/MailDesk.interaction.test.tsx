// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MailDesk from "./MailDesk";
import { mailDrafts, mailFolders, mailList, mailMove, mailSaveDraft, mailStatus, mailThread } from "@/app/mail/actions";
import { mailAssigned, mailFollowUps, mailSnoozed, mailTagBooking, mailWaiting, mailWorkspace } from "@/app/mail/kca-actions";
import { DEFAULT_SETTINGS } from "@/lib/booking/settings";
import { conversationKey } from "@/lib/mail/kca";
import type { MessageRow } from "@/app/mail/actions";

vi.mock("@/app/mail/actions", () => ({
  mailAct:vi.fn(), mailBootstrap:undefined, mailDeleteDraft:vi.fn(), mailDrafts:vi.fn(), mailFolders:vi.fn(), mailList:vi.fn(), mailMove:vi.fn(), mailSaveDraft:vi.fn(), mailStatus:vi.fn(), mailThread:vi.fn(), mailUndoMove:vi.fn(),
}));
vi.mock("@/app/mail/kca-actions", () => ({
  mailAssigned:vi.fn(), mailBriefing:undefined, mailDone:vi.fn(), mailSnoozed:vi.fn(), mailFollowUps:vi.fn(), mailRemind:vi.fn(), mailSavePersonalSignature:vi.fn(), mailSaveSignature:vi.fn(), mailSignatureSettings:vi.fn(), mailSnooze:vi.fn(), mailTagBooking:vi.fn(), mailUndoDone:vi.fn(), mailWaiting:vi.fn(), mailWorkspace:vi.fn(),
}));
vi.mock("@/app/manage/auth-actions", () => ({ signOut:vi.fn(), signOutOfMail:vi.fn() }));

function message(subject:string, uid=1):MessageRow {
  return {subject, uid, mailbox:"INBOX", from:{name:"Ada", address:"ada@example.test"}, to:[],
    date:null, seen:false, flagged:false, answered:false, hasAttachments:false, messageId:null, thread:1};
}
const accounts = ["one", "two"].map((id)=>({id, email:id+"@example.test", label:id}));
let root:Root;
let host:HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  vi.mocked(mailWorkspace).mockResolvedValue({ok:false, error:"Directory unavailable"});
  vi.mocked(mailFolders).mockResolvedValue({ok:true, data:{boxes:[{path:"INBOX", name:"Inbox", special:"inbox"}], unread:0}});
  vi.mocked(mailWaiting).mockResolvedValue({ok:true, data:{items:[], partial:false, errors:[]}});
  vi.mocked(mailFollowUps).mockResolvedValue({ok:true, data:{items:[], partial:false, errors:[]}});
  vi.mocked(mailDrafts).mockResolvedValue({ok:true, data:[]});
  vi.mocked(mailStatus).mockResolvedValue({ok:true, data:[]});
});
afterEach(async () => {
  await act(async ()=>root.unmount());
  host.remove();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("drops a late page after a mailbox switch and hides rows while the new list loads", async () => {
  type Result = Awaited<ReturnType<typeof mailList>>;
  const older = Promise.withResolvers<Result>();
  const inbox = Promise.withResolvers<Result>();
  vi.mocked(mailList).mockImplementation(async (id, _folder, _query, offset) => {
    if (id==="two") return inbox.promise;
    if (offset) return older.promise;
    return {ok:true, data:{items:[message("First mailbox")], total:2}};
  });
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await act(async ()=>host.querySelector<HTMLButtonElement>(".mail-more")!.click());
  const trigger = host.querySelector<HTMLElement>('.mb-trigger')!;
  await act(async ()=>{ trigger.click(); });
  const twoOption = Array.from(host.querySelectorAll<HTMLButtonElement>('.mb-dropdown [role="menuitemradio"]')).find((b)=>b.textContent?.includes("two"))!;
  await act(async ()=>{ twoOption.click(); });
  expect(host.querySelector(".row-main")).toBeNull();
  await act(async ()=>inbox.resolve({ok:true, data:{items:[message("Second mailbox")], total:1}}));
  await act(async ()=>older.resolve({ok:true, data:{items:[message("Old page",2)], total:2}}));
  expect(host.querySelectorAll(".row-main")).toHaveLength(1);
  expect(host.querySelector(".row-subj")?.textContent).toContain("Second mailbox");
});

it("archives only the targeted account's UID when assigned messages have matching UIDs", async () => {
  const first = {...message("First mailbox"), accountId:"one"};
  const second = {...message("Second mailbox"), accountId:"two"};
  vi.mocked(mailAssigned).mockResolvedValue({ok:true, data:{items:[first,second], partial:false, errors:[]}});
  vi.mocked(mailThread).mockResolvedValue({ok:true, data:[1, 7].map((uid)=>({
    ...message("First mailbox", uid), from:[], cc:[], text:"Hello", html:null,
    references:[], inReplyTo:null, attachments:[],
  }))});
  vi.mocked(mailMove).mockResolvedValue({ok:false, error:"Move unavailable"});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialView="Assigned"/>));
  await act(async ()=>host.querySelector<HTMLButtonElement>(".row-main")!.click());
  await act(async ()=>host.querySelector<HTMLButtonElement>('[aria-label="Archive: Second mailbox"]')!.click());
  expect(mailMove).toHaveBeenCalledWith("two", "INBOX", [1], "archive");
});

it("keeps keyboard navigation out of the previous inbox when a folder is missing", async () => {
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[message("Inbox only")], total:1}});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  const archive = Array.from(host.querySelectorAll<HTMLButtonElement>(".rail-item")).find((button)=>button.textContent==="Archive");
  await act(async ()=>archive!.click());
  expect(host.textContent).toContain("This mailbox has no Archive folder.");
  await act(async ()=>{ window.dispatchEvent(new KeyboardEvent("keydown", {key:"j"})); });
  expect(mailThread).not.toHaveBeenCalled();
});

it("can page past an inbox page with no matches for the Waiting filter", async () => {
  const waiting = {...message("Needs a reply", 2), accountId:"one"};
  vi.mocked(mailWaiting).mockResolvedValue({ok:true, data:{items:[waiting], errors:[], partial:false}});
  vi.mocked(mailList).mockImplementation(async (_id, _folder, _query, offset) => ({
    ok:true, data:{items:[offset ? waiting : message("Already answered")], total:2},
  }));
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  const filter = Array.from(host.querySelectorAll<HTMLButtonElement>(".filters button")).find((button)=>button.textContent==="Waiting");
  await act(async ()=>filter!.click());
  expect(host.querySelector(".row-main")).toBeNull();
  await act(async ()=>host.querySelector<HTMLButtonElement>(".mail-more")!.click());
  expect(host.querySelector(".row-subj")?.textContent).toContain("Needs a reply");
});

it("uses the waiting conversation's mailbox to address an immediate reply", async () => {
  const waiting = {...message("Sales follow-up"), accountId:"two"};
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[], total:0}});
  vi.mocked(mailWaiting).mockResolvedValue({ok:true, data:{items:[waiting], errors:[], partial:false}});
  vi.mocked(mailThread).mockResolvedValue({ok:true, data:[{
    ...waiting, from:[{name:"Sales", address:"two@example.test"}], to:[{name:"Ada", address:"ada@example.test"}],
    cc:[], references:[], inReplyTo:null, attachments:[], html:null, text:"Sent follow-up",
  }]});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialView="Today"/>));
  await act(async ()=>host.querySelector<HTMLButtonElement>(".reply-hint")!.click());
  expect(host.querySelector<HTMLInputElement>('input[name="to"]')?.value).toBe("ada@example.test");
  expect(host.querySelector(".dock-from")?.textContent).toContain("two@example.test");
});

it("lists every snoozed conversation, not only those on the first inbox page", async () => {
  const old = {...message("Old booking", 99), accountId:"one"};
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[message("Recent")], total:120}});
  vi.mocked(mailSnoozed).mockResolvedValue({ok:true, data:{items:[old], partial:false, errors:[]}});
  vi.mocked(mailWorkspace).mockResolvedValue({ok:true, data:{me:"one@example.test", today:"2026-11-30", directory:null, templates:[], notes:[], people:[], links:[], signature:"", errors:[],
    meta:[{mailbox_id:"one", thread_key:conversationKey("Old booking", "ada@example.test"), assigned_email:null, snoozed_until:"2099-01-01T08:00:00.000Z", updated_at:"2026-11-29T08:00:00.000Z"}]}});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialView="Snoozed"/>));
  expect(mailSnoozed).toHaveBeenCalledWith("one");
  expect(Array.from(host.querySelectorAll(".row-subj")).map((r)=>r.textContent?.trim())).toEqual(["Old booking"]);
  expect(host.querySelector(".mail-more")).toBeNull();
});

it("does not call the inbox clear while the first check is still running", async () => {
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[], total:0}});
  vi.mocked(mailWaiting).mockReturnValue(new Promise(()=>{}));
  vi.mocked(mailFollowUps).mockReturnValue(new Promise(()=>{}));
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery="" initialView="Today"/>));
  const brief = host.querySelector(".brief")!.textContent ?? "";
  expect(brief).not.toContain("Nobody is waiting");
  expect(brief).not.toContain("all caught up");
  expect(host.querySelectorAll(".brief .stat-skel").length).toBeGreaterThan(0);
});

it("hides quick-reply chips while keeping Templates in the sidebar", async () => {
  const row = message("Quote request", 1);
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[row], total:1}});
  vi.mocked(mailThread).mockResolvedValue({ok:true, data:[{
    ...row, from:[{name:"Ada", address:"ada@example.test"}], to:[{name:"One", address:"one@example.test"}],
    cc:[], references:[], inReplyTo:null, attachments:[], html:null, text:"Please quote",
  }]});
  vi.mocked(mailWorkspace).mockResolvedValue({ok:true, data:{
    me:"one@example.test", today:"2026-11-30", directory:null, notes:[], meta:[], people:[], links:[], signature:"", errors:[],
    templates:[{id:"t1", name:"Advert approved", body:"Approved.", sort_order:0, created_by:null}],
  }});
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  expect(Array.from(host.querySelectorAll<HTMLButtonElement>(".rail-item")).some((b)=>b.textContent?.includes("Templates"))).toBe(true);
  await act(async ()=>host.querySelector<HTMLButtonElement>(".row-main")!.click());
  expect(host.querySelector(".dock-pills")).toBeNull();
  await act(async ()=>host.querySelector<HTMLButtonElement>(".dock-closed")!.click());
  expect(host.querySelector(".qr-row")).toBeNull();
});

it("opens thread replies inline first, preserves typed edits on pop-out, and restores multiple minimised tabs", async () => {
  const first = message("First screen quote", 1), second = message("Second screen quote", 2);
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[first, second], total:2}});
  vi.mocked(mailThread).mockImplementation(async (_id, _box, uid) => {
    const row = uid === 1 ? first : second;
    return {ok:true, data:[{
      ...row, from:[{name:"Ada", address:"ada@example.test"}], to:[{name:"One", address:"one@example.test"}],
      cc:[], references:[], inReplyTo:null, attachments:[], html:null, text:"Hello",
    }]};
  });
  vi.mocked(mailSaveDraft).mockImplementation(async (id, mailbox_id, version, data) => ({
    ok:true, data:{id, owner_email:"one@example.test", mailbox_id, data, row_version:version+1, created_at:"2026-11-30T08:00:00.000Z", updated_at:"2026-11-30T08:00:00.000Z", send_state:"draft", send_hash:null},
  }));
  const setBody = (el: HTMLTextAreaElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await act(async ()=>host.querySelectorAll<HTMLButtonElement>(".row-main")[0].click());
  await act(async ()=>host.querySelector<HTMLButtonElement>(".dock-closed")!.click());
  expect(host.querySelector(".dock-wrap-inline .compose-reply-inline")).not.toBeNull();
  expect(host.querySelector(".compose-pop.compose-win-floating")).toBeNull();
  expect(host.querySelector(".dock-closed")).toBeNull();

  await act(async ()=>setBody(host.querySelector<HTMLTextAreaElement>('.dock-wrap-inline textarea[name="body"]')!, "Checking slot availability"));
  await act(async ()=>host.querySelector<HTMLButtonElement>('.dock-wrap-inline button[aria-label="Pop out"]')!.click());
  const popped = host.querySelector<HTMLElement>(".compose-pop.compose-win-floating");
  expect(popped).not.toBeNull();
  expect(host.querySelector(".dock-wrap-inline")).toBeNull();
  expect(host.querySelector(".dock-closed")).toBeNull();
  expect(popped!.querySelector<HTMLTextAreaElement>('textarea[name="body"]')?.value).toBe("Checking slot availability");

  await act(async ()=>popped!.querySelector<HTMLButtonElement>('button[aria-label="Minimise"]')!.click());
  expect(host.querySelectorAll(".compose-tray .compose-tab")).toHaveLength(1);
  expect(host.querySelector(".compose-pop")?.hasAttribute("hidden")).toBe(true);
  expect(host.querySelector(".dock-closed")?.textContent).toContain("Continue your reply");

  await act(async ()=>host.querySelectorAll<HTMLButtonElement>(".row-main")[1].click());
  await act(async ()=>host.querySelector<HTMLButtonElement>(".dock-closed")!.click());
  expect(host.querySelector(".dock-wrap-inline .compose-reply-inline")).not.toBeNull();
  await act(async ()=>host.querySelector<HTMLButtonElement>('.dock-wrap-inline button[aria-label="Minimise"]')!.click());
  const tabs = host.querySelectorAll<HTMLButtonElement>(".compose-tray .compose-tab-open");
  expect(tabs).toHaveLength(2);
  expect(tabs[0].textContent).toContain("First screen quote");
  expect(tabs[1].textContent).toContain("Second screen quote");

  await act(async ()=>tabs[0].click());
  expect(host.querySelectorAll(".compose-tray .compose-tab")).toHaveLength(1);
  const restored = Array.from(host.querySelectorAll<HTMLElement>(".compose-pop")).find((el)=>!el.hasAttribute("hidden"))!;
  expect(restored.querySelector<HTMLInputElement>('input[name="subject"]')?.value).toContain("First screen quote");
  expect(restored.querySelector<HTMLTextAreaElement>('textarea[name="body"]')?.value).toBe("Checking slot availability");
});

it("hides unrelated bookings automatically and lets staff tag or remove an advert by hand", async () => {
  const verify = {...message("Verification code: 482910", 1), from:{name:"NovaCloud", address:"noreply@novacloud.test"}, to:[{name:"", address:"one@example.test"}]};
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[verify], total:1}});
  vi.mocked(mailThread).mockResolvedValue({ok:true, data:[{
    ...verify, from:[verify.from], to:verify.to, cc:[], references:[], inReplyTo:null, attachments:[], html:null, text:"Your NovaCloud verification code is 482910.",
  }]});
  vi.mocked(mailWorkspace).mockResolvedValue({ok:true, data:{
    me:"one@example.test", today:"2026-11-30", templates:[], notes:[], meta:[], people:[], links:[], signature:"", errors:[],
    directory:{
      settings:DEFAULT_SETTINGS,
      advertisers:[{id:"adv-1", name:"Grace Wanjiru", phone:"+254700000001", email:"one@example.test", business:"Eldoret Bakery", paysBy:"now", createdAt:"2026-11-01"}],
      bookings:[{id:"bk-1", reference:"KCA-1001", advertiserId:"adv-1", status:"Paid", plays:100, fullPriceKes:10000, discountPercent:0, priceKes:10000, paymentNote:"", createdAt:"2026-11-02", updatedAt:"2026-11-02", request:{lengthSeconds:15, howOften:10, days:[1,2,3], blocks:["morning"], startDate:"2026-12-01", endDate:"2026-12-07"}}],
      adverts:[],
    },
  }});
  vi.mocked(mailTagBooking).mockImplementation(async (id, subject, party, ref) => ({
    ok:true, data:{mailbox_id:id, thread_key:conversationKey(subject, party), assigned_email:null, booking_reference:ref===null?null:ref.toUpperCase(), updated_at:"2026-11-30T09:00:00.000Z"},
  }));

  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await act(async ()=>host.querySelector<HTMLButtonElement>(".row-main")!.click());
  expect(host.querySelector(".bk-hero")).toBeNull();

  await act(async ()=>host.querySelector<HTMLElement>('[aria-label="Tag advert"]')!.click());
  const option = Array.from(host.querySelectorAll<HTMLButtonElement>(".tag-menu-list button")).find((b)=>b.textContent?.includes("Eldoret Bakery"))!;
  await act(async ()=>option.click());
  expect(mailTagBooking).toHaveBeenCalledWith("one", "Verification code: 482910", "noreply@novacloud.test", "KCA-1001");
  expect(host.querySelector(".bk-hero")?.textContent).toContain("KCA-1001");
  expect(host.querySelector(".bk-tag-meta")?.textContent).toContain("Tagged to this conversation");

  await act(async ()=>host.querySelector<HTMLElement>('[aria-label="Change advert"]')!.click());
  const removeBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.tag-menu button[role="menuitem"]')).find((b)=>b.textContent?.includes("Remove advert"))!;
  await act(async ()=>removeBtn.click());
  expect(mailTagBooking).toHaveBeenLastCalledWith("one", "Verification code: 482910", "noreply@novacloud.test", "");
  expect(host.querySelector(".bk-hero")).toBeNull();
});

it("drops untouched inline replies and auto-parks edited inline replies when switching threads", async () => {
  const first = message("First thread", 1), second = message("Second thread", 2);
  vi.mocked(mailList).mockResolvedValue({ok:true, data:{items:[first, second], total:2}});
  vi.mocked(mailThread).mockImplementation(async (_id, _box, uid) => {
    const row = uid === 1 ? first : second;
    return {ok:true, data:[{
      ...row, from:[{name:"Ada", address:"ada@example.test"}], to:[{name:"One", address:"one@example.test"}],
      cc:[], references:[], inReplyTo:null, attachments:[], html:null, text:"Hello",
    }]};
  });
  const setBody = (el: HTMLTextAreaElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  await act(async ()=>root.render(<MailDesk initialAccounts={accounts} initialQuery=""/>));
  await act(async ()=>host.querySelectorAll<HTMLButtonElement>(".row-main")[0].click());
  await act(async ()=>host.querySelector<HTMLButtonElement>(".dock-closed")!.click());
  expect(host.querySelector(".dock-wrap-inline")).not.toBeNull();

  // Untouched inline reply is dropped on switching threads.
  await act(async ()=>host.querySelectorAll<HTMLButtonElement>(".row-main")[1].click());
  expect(host.querySelector(".dock-wrap-inline")).toBeNull();
  expect(host.querySelector(".compose-tray")).toBeNull();

  // Edited inline reply auto-parks into the tray when switching away.
  await act(async ()=>host.querySelector<HTMLButtonElement>(".dock-closed")!.click());
  await act(async ()=>setBody(host.querySelector<HTMLTextAreaElement>('.dock-wrap-inline textarea[name="body"]')!, "Draft reply body"));
  await act(async ()=>host.querySelectorAll<HTMLButtonElement>(".row-main")[0].click());
  expect(host.querySelector(".dock-wrap-inline")).toBeNull();
  const parked = host.querySelectorAll<HTMLButtonElement>(".compose-tray .compose-tab-open");
  expect(parked).toHaveLength(1);
  expect(parked[0].textContent).toContain("Second thread");

  await act(async ()=>parked[0].click());
  const popped = host.querySelector<HTMLElement>(".compose-pop.compose-win-floating");
  expect(popped?.querySelector<HTMLTextAreaElement>('textarea[name="body"]')?.value).toBe("Draft reply body");
});
