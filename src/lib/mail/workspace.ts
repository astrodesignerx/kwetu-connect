import { getStore } from "@/lib/store";
import { loadAccount, mailboxPeople } from "./accounts";
import { emailKey } from "./kca";
import { listLinks, listMeta, listNotes, listTemplates, readSignature } from "./kca-data";
import { todayInNairobi } from "@/lib/store/validation";

/** Loads all business context for a single mailbox workspace. */
export async function loadMailWorkspace(me: string, accountId: string) {
  await loadAccount(me, accountId);
  const [directory, templates, notes, meta, people, links, signature] = await Promise.allSettled([
    getStore().mailDirectory(),
    listTemplates(),
    listNotes(),
    listMeta(me, accountId),
    mailboxPeople(me, accountId),
    listLinks(),
    readSignature(me, accountId),
  ]);
  return {
    me: emailKey(me),
    today: todayInNairobi(),
    directory: directory.status === "fulfilled" ? directory.value : null,
    templates: templates.status === "fulfilled" ? templates.value : [],
    notes: notes.status === "fulfilled" ? notes.value : [],
    meta: meta.status === "fulfilled" ? meta.value : [],
    people: people.status === "fulfilled" ? people.value : [],
    // Optional until migration 0009: without it these are empty and the rest of the workspace still loads.
    links: links.status === "fulfilled" ? links.value : [],
    signature: signature.status === "fulfilled" ? signature.value : "",
    errors: [
      directory.status === "rejected" ? "Bookings could not be loaded. Mail is still available." : "",
      templates.status === "rejected" ? "Quick replies could not be loaded. Check migration 0007." : "",
      notes.status === "rejected" ? "Client notes could not be loaded." : "",
      meta.status === "rejected" ? "Assignments could not be loaded." : "",
    ].filter(Boolean),
  };
}

export type MailWorkspaceData = Awaited<ReturnType<typeof loadMailWorkspace>>;
