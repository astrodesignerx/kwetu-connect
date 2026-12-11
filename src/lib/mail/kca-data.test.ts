import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { addMember, saveAccount } from "./accounts";
import { demoAccountFields } from "./demo";
import { assignThread, listMeta, listNotes, listTemplates, saveTemplate, deleteTemplate, saveNote, readSignature, readSignatureSettings, saveSignature, savePersonalSignature, tagThreadBooking } from "./kca-data";
beforeEach(() => {for(const key of ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY"]) vi.stubEnv(key,"");});
afterEach(() => vi.unstubAllEnvs());
describe("mail workspace persistence",() => {
  it("seeds five replies and supports create, edit, sort and delete",async () => {
    expect(await listTemplates()).toHaveLength(5);
    const row=await saveTemplate("staff@example.com",{name:"Test",body:"A reply",sort_order:40});
    expect(row.created_by).toBe("staff@example.com");
    await saveTemplate("other@example.com",{...row,body:"Edited reply",sort_order:-1});
    expect((await listTemplates())[0]).toMatchObject({id:row.id,body:"Edited reply",created_by:"staff@example.com"});
    await deleteTemplate(row.id);expect((await listTemplates()).some((t) => t.id===row.id)).toBe(false);
    await expect(saveTemplate("staff@example.com",{name:"",body:"x",sort_order:0})).rejects.toThrow();
  });
  it("authorises mailbox ownership and prevents assignment impersonation",async () => {
    const account=await saveAccount("owner@example.com",demoAccountFields("sales@example.com"));
    await expect(assignThread("intruder@example.com",account.id,"Campaign","intruder@example.com")).rejects.toThrow("not connected");
    await expect(assignThread("owner@example.com",account.id,"Campaign","other@example.com")).rejects.toThrow("access to this mailbox");
    await assignThread("owner@example.com",account.id,"Re: Campaign","OWNER@example.com");
    expect(await listMeta("owner@example.com",account.id)).toMatchObject([{thread_key:"campaign",assigned_email:"owner@example.com"}]);
    await assignThread("owner@example.com",account.id,"Campaign",null);
    expect((await listMeta("owner@example.com",account.id))[0].assigned_email).toBeNull();
  });
  it("shares client notes by normalised advertiser email and records the author",async () => {
    await saveNote("STAFF@example.com"," CLIENT@example.com "," Call before changing dates ");
    const note=(await listNotes()).find((n) => n.advertiser_email==="client@example.com");
    expect(note).toMatchObject({note:"Call before changing dates",updated_by:"staff@example.com"});
    await saveNote("other@example.com","client@example.com","");
    expect((await listNotes()).find((n) => n.advertiser_email==="client@example.com")?.note).toBe("");
  });
  it("pins, dismisses and clears manual booking tags per conversation", async () => {
    const account = await saveAccount("owner@example.com", demoAccountFields("tags@example.com"));
    await expect(tagThreadBooking("intruder@example.com", account.id, "Code", "noreply@host.test", "KCA-101")).rejects.toThrow("not connected");
    await expect(tagThreadBooking("owner@example.com", account.id, "Code", "noreply@host.test", "BAD-101")).rejects.toThrow("Choose a booking");
    await tagThreadBooking("OWNER@example.com", account.id, "Re: Artwork", "client@example.com", " kca-2026 ");
    expect(await listMeta("owner@example.com", account.id)).toMatchObject([{ thread_key: "artwork | client@example.com", booking_reference: "KCA-2026", booking_tagged_by: "owner@example.com" }]);
    await tagThreadBooking("owner@example.com", account.id, "Artwork", "client@example.com", "");
    expect((await listMeta("owner@example.com", account.id))[0].booking_reference).toBe("");
    await tagThreadBooking("owner@example.com", account.id, "Artwork", "client@example.com", null);
    expect((await listMeta("owner@example.com", account.id))[0]).toMatchObject({ booking_reference: null, booking_tagged_by: null, booking_tagged_at: null });
  });
  it("supports mailbox default signatures and per-staff overrides on shared mailboxes", async () => {
    (globalThis as typeof globalThis & { kcaMailStaff?: Map<string, string> }).kcaMailStaff = new Map([
      ["owner@example.com", "Owner"],
      ["chumz@example.com", "Chumz"],
    ]);
    const account = await saveAccount("owner@example.com", demoAccountFields("info@example.com"));
    await addMember("owner@example.com", account.id, "chumz@example.com");
    await saveSignature("owner@example.com", account.id, "Team default signature");
    expect(await readSignature("chumz@example.com", account.id)).toBe("Team default signature");

    await savePersonalSignature("CHUMZ@example.com", account.id, "Chumz personal card");
    expect(await readSignature("chumz@example.com", account.id)).toBe("Chumz personal card");
    expect(await readSignature("owner@example.com", account.id)).toBe("Team default signature");

    const chumzSettings = await readSignatureSettings("chumz@example.com", account.id);
    expect(chumzSettings).toEqual({
      mailbox: "Team default signature",
      personal: "Chumz personal card",
      canEditMailbox: false,
      personalSupported: true,
    });

    // Clearing the personal override falls back to the mailbox default cleanly.
    await savePersonalSignature("chumz@example.com", account.id, "");
    expect(await readSignature("chumz@example.com", account.id)).toBe("Team default signature");
    await expect(savePersonalSignature("outsider@example.com", account.id, "Hack")).rejects.toThrow("not connected");
  });
});
