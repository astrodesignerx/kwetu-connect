import { requireStaff } from "@/lib/auth/server";
import { listAccounts, type AccountView } from "@/lib/mail/accounts";
import { encryptionConfigured } from "@/lib/mail/crypto";
import { mailDemoEnabled } from "@/lib/mail/demo";
import { seedDemoMailboxes } from "@/lib/mail/demo-sharing";
import { listDrafts, type SavedDraft } from "@/lib/mail/drafts";
import { loadMailWorkspace, type MailWorkspaceData } from "@/lib/mail/workspace";
import { readMailHref } from "@/components/mail/mail-url";
import MailDesk from "@/components/mail/MailDesk";

// Mail is read live from the mailbox's own server; a slow server gets up to a minute per step.
export const maxDuration = 60;

type Search = Record<string, string | string[] | undefined>;

export default async function MailPage({ searchParams }: { searchParams: Promise<Search> }) {
  const staff = await requireStaff("/mail");
  const params = await searchParams;
  const demo = mailDemoEnabled();
  if (!demo && !encryptionConfigured()) return <section className="panel mail-unavailable" role="status">
    <h1>Mail setup is incomplete</h1>
    <p>Ask your site administrator to configure mailbox password encryption.</p>
  </section>;
  let accounts: AccountView[] = [];
  let failed = false;
  try { if (demo) await seedDemoMailboxes(staff.email); accounts = await listAccounts(staff.email); } catch { failed = true; }
  if (failed) return <section className="panel mail-unavailable" role="alert">
    <h1>Could not load your mailboxes</h1>
    <p>Reload the page to try again.</p>
  </section>;
  // The address names the view, mailbox and open conversation, so a reload or shared link lands in the same place.
  const at = readMailHref(params, accounts.map((a) => a.id));
  let initialWorkspace: MailWorkspaceData | null = null;
  let initialDrafts: SavedDraft[] | null = null;
  if (at.accountId) {
    const [ws, dr] = await Promise.allSettled([
      loadMailWorkspace(staff.email, at.accountId),
      listDrafts(staff.email, at.accountId),
    ]);
    if (ws.status === "fulfilled") initialWorkspace = ws.value;
    if (dr.status === "fulfilled") initialDrafts = dr.value;
  }
  return <MailDesk me={staff.email} demo={demo} initialAccounts={accounts} initialQuery={at.search} initialLocation={at} initialWorkspace={initialWorkspace} initialDrafts={initialDrafts} />;
}
