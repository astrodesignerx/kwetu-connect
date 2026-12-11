import { beforeEach, describe, expect, it, vi } from "vitest";
const mock=vi.hoisted(() => ({auth:vi.fn(),directory:vi.fn(),account:vi.fn(),templates:vi.fn(),notes:vi.fn(),meta:vi.fn(),assign:vi.fn(),save:vi.fn(),remove:vi.fn(),saveNote:vi.fn(),tagBooking:vi.fn(),rows:vi.fn(),briefing:vi.fn(),sigSettings:vi.fn(),savePersonalSig:vi.fn()}));
vi.mock("@/lib/auth/server",() => ({requireStaff:mock.auth}));
vi.mock("@/lib/store",() => ({getStore:() => ({mailDirectory:mock.directory})}));
vi.mock("@/lib/mail/accounts",() => ({loadAccount:mock.account,mailboxPeople:async()=>[],listAccounts:async()=>[]}));
vi.mock("@/lib/mail/conversations",() => ({conversationRows:mock.rows,conversationBriefing:mock.briefing}));
vi.mock("@/lib/mail/kca-data",() => ({listTemplates:mock.templates,listNotes:mock.notes,listMeta:mock.meta,assignThread:mock.assign,saveTemplate:mock.save,deleteTemplate:mock.remove,saveNote:mock.saveNote,tagThreadBooking:mock.tagBooking,listLinks:async()=>[],readSignature:async()=>"",readSignatureSettings:mock.sigSettings,saveSignature:async()=>"",savePersonalSignature:mock.savePersonalSig}));
import { mailAssign, mailAssigned, mailBriefing, mailClientConversations, mailDeleteTemplate, mailSaveNote, mailSavePersonalSignature, mailSaveTemplate, mailSignatureSettings, mailTagBooking, mailWaiting, mailWorkspace } from "./kca-actions";
beforeEach(() => {vi.resetAllMocks();mock.auth.mockResolvedValue({email:"staff@example.com"});mock.account.mockResolvedValue({});mock.templates.mockResolvedValue([]);mock.notes.mockResolvedValue([]);mock.meta.mockResolvedValue([]);});
describe("private KCA mail actions",() => {
  it("requires staff auth on every new entry point",async () => {
    mock.auth.mockRejectedValue(new Error("sign-in"));
    const calls=[() => mailWorkspace("a"),() => mailBriefing(),() => mailAssign("a","s",null),() => mailAssigned("a"),() => mailClientConversations(["c@example.com"]),() => mailWaiting(),() => mailSaveNote("c@example.com","n"),() => mailSaveTemplate({name:"n",body:"b",sort_order:0}),() => mailDeleteTemplate("id"),() => mailTagBooking("a","s","c@example.com","KCA-1"),() => mailSignatureSettings("a"),() => mailSavePersonalSignature("a","sig")];
    for(const call of calls) await expect(call()).rejects.toThrow("sign-in");
    expect(mock.assign).not.toHaveBeenCalled();expect(mock.save).not.toHaveBeenCalled();expect(mock.remove).not.toHaveBeenCalled();expect(mock.saveNote).not.toHaveBeenCalled();expect(mock.tagBooking).not.toHaveBeenCalled();expect(mock.savePersonalSig).not.toHaveBeenCalled();
  });
  it("loads one booking snapshot and keeps mail usable when bookings fail",async () => {
    mock.directory.mockRejectedValue(new Error("offline"));const r=await mailWorkspace("a");
    expect(r.ok).toBe(true);if(r.ok) {expect(r.data.directory).toBeNull();expect(r.data.errors).toContain("Bookings could not be loaded. Mail is still available.");}
    expect(mock.directory).toHaveBeenCalledTimes(1);expect(mock.account).toHaveBeenCalledWith("staff@example.com","a");
  });
  it("never trusts a claimed owner and delegates the authenticated actor",async () => {
    mock.assign.mockResolvedValue({assigned_email:"staff@example.com"});
    await mailAssign("a","Subject","staff@example.com");
    expect(mock.assign).toHaveBeenCalledWith("staff@example.com","a","Subject","staff@example.com",undefined);
  });
  it("validates manually tagged booking references against the booking directory",async () => {
    mock.directory.mockResolvedValue({bookings:[{reference:"KCA-100"}]});
    mock.tagBooking.mockResolvedValue({thread_key:"s",booking_reference:"KCA-100"});
    expect(await mailTagBooking("a","s","c@example.com","KCA-999")).toEqual({ok:false,error:"Choose a booking from the manager."});
    expect(mock.tagBooking).not.toHaveBeenCalled();
    expect((await mailTagBooking("a","s","c@example.com","kca-100")).ok).toBe(true);
    expect(mock.tagBooking).toHaveBeenCalledWith("staff@example.com","a","s","c@example.com","kca-100");
    await mailTagBooking("a","s","c@example.com","");
    expect(mock.tagBooking).toHaveBeenLastCalledWith("staff@example.com","a","s","c@example.com","");
  });
});
