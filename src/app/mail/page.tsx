import { requireStaff } from "@/lib/auth/server";
import { listAccounts, type AccountView } from "@/lib/mail/accounts";
import { readCachedBootstrap, readCachedBriefing, type CachedBootstrap, type CachedBriefing } from "@/lib/mail/cache";
import type { Special } from "@/lib/mail/client";
import { encryptionConfigured } from "@/lib/mail/crypto";
import { mailDemoEnabled } from "@/lib/mail/demo";
import { seedDemoMailboxes } from "@/lib/mail/demo-sharing";
import { listDrafts, type SavedDraft } from "@/lib/mail/drafts";
import { listMeta } from "@/lib/mail/kca-data";
import { loadMailWorkspace, type MailWorkspaceData } from "@/lib/mail/workspace";
import { readMailHref } from "@/components/mail/mail-url";
import MailDesk from "@/components/mail/MailDesk";

// Mail is read live from the mailbox's own server; a slow server gets up to a minute per step.
export const maxDuration = 60;

type Search = Record<string, string | string[] | undefined>;
const CACHE_SPECIAL: Record<string, Special> = {
  Inbox: "inbox",
  Sent: "sent",
  Archive: "archive",
  Spam: "spam",
  Bin: "trash",
  Starred: "starred",
};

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
  const activeAccount = accounts.find((a) => a.id === at.accountId);
  const cacheSpecial = CACHE_SPECIAL[at.view];
  let initialWorkspace: MailWorkspaceData | null = null;
  let initialDrafts: SavedDraft[] | null = null;
  let initialBootstrap: CachedBootstrap | null = null;
  let initialBriefing: CachedBriefing | null = null;
  if (at.accountId) {
    const canBootstrapCache = !demo && !!activeAccount && !!cacheSpecial && at.filter !== "snoozed";
    const prefetchBriefing = async () => {
      if (demo) return null;
      const entries = await Promise.all(accounts.map(async (a) => [a.id, await listMeta(staff.email, a.id).catch(() => [])] as const));
      return readCachedBriefing(accounts, new Map(entries));
    };
    const [ws, dr, boot, brief] = await Promise.allSettled([
      loadMailWorkspace(staff.email, at.accountId),
      listDrafts(staff.email, at.accountId),
      canBootstrapCache
        ? readCachedBootstrap(at.accountId, activeAccount!.email, cacheSpecial, { text: at.search, unread: at.filter === "unread", flagged: at.view === "Starred" || at.filter === "starred" }, 40)
        : Promise.resolve(null),
      prefetchBriefing(),
    ]);
    if (ws.status === "fulfilled") initialWorkspace = ws.value;
    if (dr.status === "fulfilled") initialDrafts = dr.value;
    if (boot.status === "fulfilled") initialBootstrap = boot.value;
    if (brief.status === "fulfilled") initialBriefing = brief.value;
  }
  return <MailDesk me={staff.email} demo={demo} initialAccounts={accounts} initialQuery={at.search} initialLocation={at} initialWorkspace={initialWorkspace} initialDrafts={initialDrafts} initialBootstrap={initialBootstrap} initialBriefing={initialBriefing} />;
}
