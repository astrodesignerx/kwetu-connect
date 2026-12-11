"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { disconnectMailbox, mailSharing, mailAddMember, mailRemoveMember, mailRename } from "@/app/mail/actions";
import type { AccountView } from "@/lib/mail/accounts";
import {
  KCA_MAIL_LOGO_PREVIEW_URL,
  cardFromLegacyText,
  defaultSignatureCard,
  parseSignatureCard,
  serializeSignatureCard,
  signaturePlainText,
  type SignatureCard,
} from "@/lib/mail/signature";
import ConnectMailbox from "./ConnectMailbox";
import MailIcon, { type MailIconName } from "./MailIcon";
import { useConfirm } from "./MailOverlay";
import { MailThemeCards } from "./MailTheme";
import { checkedAgo, signatureHtml } from "./mail-format";
import { mailRequest } from "./mail-request";
import { mailReadSignature, mailSavePersonalSignature, mailSaveSignature, mailSignatureSettings } from "@/app/mail/kca-actions";
import { SHORTCUTS } from "./shortcuts";

type Section = "mailboxes" | "signature" | "team" | "appearance" | "shortcuts";
type SharingData = Extract<Awaited<ReturnType<typeof mailSharing>>, { ok: true }>["data"];
type SignatureSettings = { mailbox: string; personal: string; canEditMailbox: boolean; personalSupported: boolean };
const SECTIONS: [Section, string, MailIconName][] = [
  ["mailboxes", "Mailboxes", "unread"],
  ["signature", "Signature", "compose"],
  ["team", "Team access", "clients"],
  ["appearance", "Appearance", "sun"],
  ["shortcuts", "Shortcuts", "key"],
];

function SignatureForm({
  accountId,
  accountEmail,
  scope,
  initialRaw,
  fallbackMailboxRaw,
  personalSupported,
  staffName,
  onSavedRaw,
}: {
  accountId: string;
  accountEmail: string;
  scope: "mailbox" | "personal";
  initialRaw: string;
  fallbackMailboxRaw: string;
  personalSupported: boolean;
  staffName: string;
  onSavedRaw: (nextRaw: string) => void;
}) {
  const initialCard = parseSignatureCard(initialRaw);
  const [mode, setMode] = useState<"card" | "text">(() => (initialRaw.trim() && !initialCard ? "text" : "card"));
  const [card, setCard] = useState<SignatureCard>(() => initialCard ?? defaultSignatureCard(accountEmail, scope === "personal" ? staffName : ""));
  const [text, setText] = useState<string>(() => (initialCard ? "" : initialRaw));
  const [surface, setSurface] = useState<"light" | "dark">("light");
  const [message, setMessage] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const patch = (next: Partial<SignatureCard>) => {
    setMessage("");
    setCopyStatus("");
    setCard((old) => ({ ...old, ...next }));
  };

  const serialized = mode === "card" ? serializeSignatureCard(card) : text.trim();
  const hasSaved = !!initialRaw.trim();
  const usingFallback = scope === "personal" && !hasSaved && !!fallbackMailboxRaw.trim();
  const previewSource = serialized || (scope === "personal" ? fallbackMailboxRaw : "");
  const previewHtml = previewSource ? signatureHtml(previewSource, { logoUrl: KCA_MAIL_LOGO_PREVIEW_URL }) : "";

  const persist = async (nextValue: string, savedLabel: string) => {
    setBusy(true);
    setMessage("");
    const result = scope === "personal"
      ? await mailRequest(mailSavePersonalSignature(accountId, nextValue))
      : await mailRequest(mailSaveSignature(accountId, nextValue));
    setBusy(false);
    if (result.ok) {
      setMessage(savedLabel);
      onSavedRaw(result.data);
    } else {
      setMessage(result.error);
    }
  };

  const copyForClient = async () => {
    if (!previewSource) return;
    const html = signatureHtml(previewSource);
    const plain = signaturePlainText(previewSource);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(html);
      } else {
        throw new Error("Clipboard unavailable");
      }
      setCopyStatus("Copied for Outlook and Gmail");
    } catch {
      setCopyStatus("Could not access clipboard. Copy directly from the preview.");
    }
  };

  return <div className="sig-split">
    <form className="sig-editor-col" onSubmit={(e) => { e.preventDefault(); void persist(serialized, serialized ? "Signature saved" : "Signature cleared"); }}>
      <div className="sig-mode-bar">
        <div className="client-seg" role="group" aria-label="Signature format">
          <button type="button" aria-pressed={mode === "card"} onClick={() => { if (mode === "text") { setCard(cardFromLegacyText(text, accountEmail, staffName)); setMode("card"); } }}>Brand card</button>
          <button type="button" aria-pressed={mode === "text"} onClick={() => { if (mode === "card") { if (!text.trim() && serialized) setText(signaturePlainText(serialized)); setMode("text"); } }}>Plain text</button>
        </div>
        {!hasSaved && <span className="pill mute sig-status-pill">{scope === "personal" ? "Using mailbox default" : "Not saved yet"}</span>}
        {hasSaved && <span className="pill stage stage-live sig-status-pill">Active</span>}
      </div>

      {mode === "card" ? <>
        <div className="sig-layout-bar">
          <span className="sig-mini-label">Layout</span>
          <div className="client-seg" role="group" aria-label="Signature layout">
            <button type="button" aria-pressed={card.layout === "classic"} onClick={() => patch({ layout: "classic" })}>Editorial card</button>
            <button type="button" aria-pressed={card.layout === "compact"} onClick={() => patch({ layout: "compact" })}>Compact strip</button>
          </div>
        </div>

        <div className="sig-form-grid">
          <label className="field"><span>Closing</span><input type="text" maxLength={60} value={card.closing} placeholder="Warm regards," onChange={(e) => patch({ closing: e.target.value })} /></label>
          <label className="field"><span>Full name</span><input type="text" maxLength={80} value={card.name} placeholder="Victoria Ngeny" onChange={(e) => patch({ name: e.target.value })} /></label>
          <label className="field"><span>Role or title</span><input type="text" maxLength={100} value={card.role} placeholder="Advertising & Bookings Lead" onChange={(e) => patch({ role: e.target.value })} /></label>
          <label className="field"><span>Company</span><input type="text" maxLength={100} value={card.company} placeholder="Kwetu Connect Advertising" onChange={(e) => patch({ company: e.target.value })} /></label>
          <label className="field"><span>Phone</span><input type="tel" maxLength={40} value={card.phone} placeholder="+254 729 911 021" onChange={(e) => patch({ phone: e.target.value })} /></label>
          <label className="field"><span>WhatsApp (optional)</span><input type="tel" maxLength={40} value={card.whatsapp} placeholder="Uses phone if blank" onChange={(e) => patch({ whatsapp: e.target.value })} /></label>
          <label className="field"><span>Email</span><input type="email" maxLength={120} value={card.email} placeholder={accountEmail} onChange={(e) => patch({ email: e.target.value })} /></label>
          <label className="field"><span>Website</span><input type="text" maxLength={120} value={card.website} placeholder="kwetuconnectads.co.ke" onChange={(e) => patch({ website: e.target.value })} /></label>
          <label className="field sig-field-full"><span>Location</span><input type="text" maxLength={120} value={card.location} placeholder="Kisumu Ndogo Road, Eldoret" onChange={(e) => patch({ location: e.target.value })} /></label>
          <label className="field"><span>Booking button text</span><input type="text" maxLength={60} value={card.ctaLabel} placeholder="Book our Eldoret DOOH screen" onChange={(e) => patch({ ctaLabel: e.target.value })} /></label>
          <label className="field"><span>Booking link URL</span><input type="text" maxLength={200} value={card.ctaUrl} placeholder="https://kwetuconnectads.co.ke/book" onChange={(e) => patch({ ctaUrl: e.target.value })} /></label>
        </div>

        <label className="sig-check-row">
          <input type="checkbox" checked={card.showLogo} onChange={(e) => patch({ showLogo: e.target.checked })} />
          <span>Show Kwetu Connect logo mark</span>
        </label>
      </> : <div className="sig-plain-box">
        <label className="field">
          <span>Signature for {accountEmail}</span>
          <textarea rows={6} maxLength={2000} value={text} placeholder={"Warm regards,\nKwetu Connect Advertising\n+254 729 911 021"} onChange={(e) => { setMessage(""); setText(e.target.value); }} />
          <small className="muted">Added under new emails and replies from this address. **Bold**, *italic* and links work here too.</small>
        </label>
        <button type="button" className="btn line sm" style={{ marginBottom: 12 }} onClick={() => { setCard(cardFromLegacyText(text, accountEmail, staffName)); setMode("card"); }}>
          <MailIcon name="compose" size="xs" />Switch to brand card
        </button>
      </div>}

      {scope === "personal" && !personalSupported && (
        <p className="muted" style={{ fontSize: "12.5px", margin: "8px 0 10px" }}>Personal overrides need migration 0011 applied before saving.</p>
      )}

      <div className="btn-row">
        <button className="btn gold" disabled={busy || (mode === "card" && !serialized)}>
          <MailIcon name="check" size="xs" />{scope === "personal" ? "Save personal signature" : "Save signature"}
        </button>
        {hasSaved && (
          <button type="button" className="btn ghost" disabled={busy} onClick={() => { setText(""); void persist("", scope === "personal" ? "Reverted to mailbox default" : "Signature cleared"); }}>
            {scope === "personal" ? "Use mailbox default" : "Clear"}
          </button>
        )}
        {message && <span className="tpl-status" role="status">{message}</span>}
      </div>
    </form>

    <div className="sig-preview-col">
      <div className="sig-preview-head">
        <div className="sec-h" style={{ margin: 0 }}><MailIcon name="eye" size="sm" />Preview</div>
        <div className="client-seg sig-surface-seg" role="group" aria-label="Preview background">
          <button type="button" aria-pressed={surface === "light"} onClick={() => setSurface("light")}>Light</button>
          <button type="button" aria-pressed={surface === "dark"} onClick={() => setSurface("dark")}>Dark</button>
        </div>
      </div>
      <div className="card sig-preview-box">
        <div className="sig-preview-stage" data-surface={surface}>
          <p className="sig-mock-body">Thank you for sending through the artwork for your Eldoret billboard campaign.</p>
          {usingFallback && <p className="sig-preview-note">No personal override saved yet. Outgoing mail uses the shared mailbox default until you save.</p>}
          {previewHtml ? <div className="signature-preview-html" dangerouslySetInnerHTML={{ __html: previewHtml }} /> : <p className="muted">No signature set yet.</p>}
        </div>
        <div className="sig-preview-foot">
          <div className="sig-brandline"><MailIcon name="screen" size="xs" />kwetuconnectads.co.ke</div>
          {previewHtml && (
            <button type="button" className="btn line sm" onClick={() => void copyForClient()}>
              <MailIcon name="copy" size="xs" />Copy for Outlook / Gmail
            </button>
          )}
        </div>
        {copyStatus && <p className="tpl-status" role="status" style={{ margin: "8px 0 0" }}>{copyStatus}</p>}
      </div>
    </div>
  </div>;
}

/** One signature per mailbox, with optional personal overrides on shared mailboxes. */
function SignatureEditor({
  accountId,
  accountEmail,
  owned,
  staffName,
  cached,
  onCached,
  onSaved,
}: {
  accountId: string;
  accountEmail: string;
  owned: boolean;
  staffName: string;
  cached?: SignatureSettings;
  onCached?: (id: string, data: SignatureSettings) => void;
  onSaved?: (effective: string) => void;
}) {
  const [settings, setSettings] = useState<SignatureSettings | null>(() => cached ?? null);
  const [scope, setScope] = useState<"mailbox" | "personal">(() => (!owned || cached?.personal.trim()) ? "personal" : "mailbox");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (cached !== undefined) return;
    let live = true;
    const load = typeof mailSignatureSettings === "function"
      ? mailRequest(mailSignatureSettings(accountId))
      : mailRequest(mailReadSignature(accountId)).then((r) => (
          r.ok
            ? { ok: true as const, data: { mailbox: r.data, personal: "", canEditMailbox: owned, personalSupported: false } }
            : r
        ));
    void load.then((r) => {
      if (!live) return;
      if (r.ok) {
        setSettings(r.data);
        setScope(!r.data.canEditMailbox || r.data.personal.trim() ? "personal" : "mailbox");
        onCached?.(accountId, r.data);
      } else {
        const empty: SignatureSettings = { mailbox: "", personal: "", canEditMailbox: owned, personalSupported: false };
        setSettings(empty);
        setError(r.error);
      }
    });
    return () => { live = false; };
  }, [accountId, cached, onCached, owned]);

  if (!settings) return <p className="muted">Loading signature...</p>;

  const activeScope: "mailbox" | "personal" = settings.canEditMailbox ? scope : "personal";
  const currentRaw = activeScope === "personal" ? settings.personal : settings.mailbox;

  return <div className="sig-shell">
    {error && <p className="alert" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
    {settings.canEditMailbox ? (
      <div className="sig-scope-bar">
        <div className="client-seg" role="group" aria-label="Signature scope">
          <button type="button" aria-pressed={activeScope === "mailbox"} onClick={() => setScope("mailbox")}>Mailbox default</button>
          <button type="button" aria-pressed={activeScope === "personal"} onClick={() => setScope("personal")}>My personal signature</button>
        </div>
        <span className="muted">
          {activeScope === "personal"
            ? `Overrides ${accountEmail} when you write from it.`
            : `Used by anyone replying from ${accountEmail} without a personal override.`}
        </span>
      </div>
    ) : (
      <div className="sig-scope-bar">
        <span className="pill mute">Shared mailbox</span>
        <span className="muted">Set your own name and role when answering {accountEmail}.</span>
      </div>
    )}
    <SignatureForm
      key={`${accountId}:${activeScope}:${revision}`}
      accountId={accountId}
      accountEmail={accountEmail}
      scope={activeScope}
      initialRaw={currentRaw}
      fallbackMailboxRaw={settings.mailbox}
      personalSupported={settings.personalSupported}
      staffName={staffName}
      onSavedRaw={(nextRaw) => {
        const next: SignatureSettings = activeScope === "personal"
          ? { ...settings, personal: nextRaw }
          : { ...settings, mailbox: nextRaw };
        setSettings(next);
        onCached?.(accountId, next);
        onSaved?.(next.personal.trim() || next.mailbox);
        if (!nextRaw) setRevision((n) => n + 1);
      }}
    />
  </div>;
}

function MailboxSharingPanel({ account: a, cached, onCached, onRemoved }: { account: AccountView; cached?: SharingData; onCached?: (id: string, data: SharingData) => void; onRemoved: () => void }) {
  const [sharing, setSharing] = useState<SharingData | null>(() => cached ?? null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [tick, setTick] = useState(0);
  useEffect(() => {
    if (tick === 0 && cached) return;
    let live = true;
    void mailRequest(mailSharing(a.id)).then((r) => {
      if (!live) return;
      if (r.ok) { setSharing(r.data); onCached?.(a.id, r.data); } else setError(r.error);
    });
    return () => { live = false; };
  }, [a.id, tick, cached, onCached]);
  const owned = !!sharing && sharing.me.toLowerCase() === sharing.owner;
  const ownerName = sharing?.people.find((p) => p.email === sharing.owner)?.name ?? a.owner_email ?? "the owner";
  const action = async (fn: Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, remove = false) => {
    setBusy(true); setError("");
    const r = await mailRequest(fn);
    setBusy(false);
    if (r.ok) { if (remove) onRemoved(); else setTick((n) => n + 1); } else setError(r.error);
  };
  return <article className="card team-card">
    <div className="team-card-head">
      <span className="av" data-tone="amber"><MailIcon name="unread" size="xs" /></span>
      <div><b>{a.label || a.email}</b>{a.label && a.label.trim().toLowerCase() !== a.email.trim().toLowerCase() && <span className="mono">{a.email}</span>}</div>
    </div>
    <div className="mailbox-sharing">
      {!sharing ? <p className="muted">Loading team access...</p> : owned ? <>
        {sharing.people.filter((p) => p.email !== sharing.owner).map((p) => (
          <div className="member-row" key={p.email}>
            <span><b>{p.name}</b><small>{p.email}</small></span>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => void action(mailRemoveMember(a.id, p.email))}>Remove</button>
          </div>
        ))}
        {sharing.people.length === 1 && <p className="muted">Only you have access to this mailbox.</p>}
        <form className="member-add" onSubmit={(e) => { e.preventDefault(); const email = String(new FormData(e.currentTarget).get("email") ?? ""); if (email) void action(mailAddMember(a.id, email)); }}>
          <label className="sr" htmlFor={`member-${a.id}`}>Add staff member</label>
          <select id={`member-${a.id}`} name="email" aria-label={`Share ${a.email} with`} required defaultValue="">
            <option value="">Choose a colleague</option>
            {sharing.staff.filter((p) => !sharing.people.some((m) => m.email === p.email)).map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}
          </select>
          <button className="btn line sm" disabled={busy}>Share</button>
        </form>
      </> : <div className="member-row">
        <span>Shared by {ownerName}</span>
        <button type="button" className="btn line sm" disabled={busy} onClick={() => void action(mailRemoveMember(a.id, sharing.me), true)}>Leave</button>
      </div>}
      {error && <p className="alert" role="alert">{error}</p>}
    </div>
  </article>;
}

/** True when this staff member owns the mailbox: only the owner may rename, reconnect, remove it or set its signature. */
const ownedBy = (a: AccountView, me: string) => !a.owner_email || !me || a.owner_email.toLowerCase() === me.toLowerCase();

function MailboxRow({ account: a, owned, onReconnect, onRemoved, onChanged }: { account: AccountView; owned: boolean; onReconnect: () => void; onRemoved: () => void; onChanged: (patch: Partial<AccountView>) => void }) {
  const [renaming, setRenaming] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [confirmDialog, ask] = useConfirm();
  const remove = async () => {
    if (!await ask({ title: `Remove ${a.email}?`, text: "Everyone it is shared with loses access here. Mail on the mail server is not touched.", action: "Remove mailbox", icon: "inbox" })) return;
    setBusy(true); setError("");
    const r = await mailRequest(disconnectMailbox(a.id));
    setBusy(false);
    if (r.ok) onRemoved(); else setError(r.error);
  };
  return <div className={`mbox-row ${a.last_error ? "err" : ""}`}>
    <div className="mbox-top">
      <span className="av" data-tone="amber"><MailIcon name="unread" size="xs" /></span>
      <div className="mbox-main">
        <b>{a.label || a.email}<i className={`dot ${a.last_error ? "warn" : ""}`} /></b>
        {a.label && a.label.trim().toLowerCase() !== a.email.trim().toLowerCase() && <span className="mono">{a.email}</span>}
        <span>{a.last_error || checkedAgo(a.last_synced_at)}</span>
      </div>
      {!owned ? <div className="mbox-acts"><small className="muted">Shared by {a.owner_email}. Leave it under Team access.</small></div> : <div className="mbox-acts">
        {a.last_error ? (
          <button type="button" className="btn gold sm" onClick={onReconnect}>Reconnect</button>
        ) : (
          <button type="button" className="btn ghost sm" onClick={onReconnect}><MailIcon name="refresh" size="xs" />Server settings</button>
        )}
        <button type="button" className="btn ghost sm" onClick={() => setRenaming((v) => !v)}>Rename</button>
        <button type="button" className="btn ghost sm bad-btn" disabled={busy} onClick={() => void remove()}>Remove</button>
      </div>}
    </div>
    {renaming && <form className="member-add mbox-rename" onSubmit={async (e) => {
      e.preventDefault();
      const label = String(new FormData(e.currentTarget).get("label"));
      setBusy(true); setError("");
      const r = await mailRequest(mailRename(a.id, label));
      setBusy(false);
      if (r.ok) { onChanged({ label }); setRenaming(false); } else setError(r.error);
    }}>
      <label>Mailbox label<input name="label" defaultValue={a.label} required maxLength={60} /></label>
      <button className="btn gold sm" disabled={busy}>Save</button>
      <button type="button" className="btn ghost sm" onClick={() => setRenaming(false)}>Cancel</button>
    </form>}
    {error && <p className="alert" role="alert">{error}</p>}
    {confirmDialog}
  </div>;
}

export default function MailSettings({ accounts, demo, me = "", staffName = "", onAccounts, onSignature, headerStart, onSearchPalette }: {
  accounts: AccountView[]; me?: string; staffName?: string; demo: boolean; onAccounts?: (accounts: AccountView[]) => void; onSignature?: (accountId: string, signature: string) => void;
  headerStart?: ReactNode; onSearchPalette?: () => void;
}) {
  const [section, setSection] = useState<Section>("mailboxes");
  const [reconnect, setReconnect] = useState<AccountView | undefined>();
  const [adding, setAdding] = useState(accounts.length === 0);
  const [sigAccountId, setSigAccountId] = useState(accounts[0]?.id ?? "");
  const activeSigAccount = accounts.find((a) => a.id === sigAccountId) ?? accounts[0];
  const [sigCache, setSigCache] = useState<Record<string, SignatureSettings>>({});
  const [shareCache, setShareCache] = useState<Record<string, SharingData>>({});
  const cacheSig = useCallback((id: string, sig: SignatureSettings) => setSigCache((prev) => ({ ...prev, [id]: sig })), []);
  const cacheShare = useCallback((id: string, data: SharingData) => setShareCache((prev) => ({ ...prev, [id]: data })), []);

  return <section className="panel main mail-settings-panel split-view">
    <header className="view-head">
      {headerStart}
      <h1>Settings</h1>
      <span className="vh-sp" />
      {onSearchPalette && <button type="button" className="vsearch" onClick={onSearchPalette} aria-label="Search mail, clients and bookings"><MailIcon name="search" size="xs" /><span>Search mail, clients, bookings</span><kbd>/</kbd></button>}
    </header>
    <div className="set-shell">
      <nav className="set-nav" aria-label="Settings sections">
        {SECTIONS.map(([key, label, icon]) => (
          <button key={key} type="button" aria-current={section === key ? "true" : undefined} onClick={() => setSection(key)}>
            <MailIcon name={icon} size="sm" /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="set-body"><div className="set-in">
        {section === "mailboxes" && <>
          <h2>Mailboxes</h2>
          <p className="set-lede">Mail is read live from each mailbox&apos;s own server every 5 minutes in the background and every 2 minutes while this page is open.</p>
          {accounts.length > 0 && <div className="card mbox-list">
            {accounts.map((a) => (
              <MailboxRow key={a.id} account={a} owned={ownedBy(a, me)}
                onReconnect={() => { setReconnect(a); setAdding(true); }}
                onChanged={(patch) => onAccounts?.(accounts.map((row) => row.id === a.id ? { ...row, ...patch } : row))}
                onRemoved={() => onAccounts?.(accounts.filter((row) => row.id !== a.id))} />
            ))}
          </div>}
          {(adding || reconnect) ? (
            <div className="set-connect">
              <ConnectMailbox key={reconnect?.id ?? "connect"} demo={demo} first={!accounts.length} account={reconnect}
                onCancel={accounts.length ? () => { setAdding(false); setReconnect(undefined); } : undefined}
                onConnected={(account) => { onAccounts?.([...accounts.filter((a) => a.id !== account.id), account]); setAdding(false); setReconnect(undefined); }} />
            </div>
          ) : (
            <button type="button" className="btn line" style={{ marginTop: 14 }} onClick={() => setAdding(true)}>
              <MailIcon name="plus" size="xs" />Add a mailbox
            </button>
          )}
          <p className="fine" style={{ marginTop: 18 }}><MailIcon name="lock" size="sm" /><span>Passwords are encrypted before storage. Colleagues can answer a shared address without seeing its password.</span></p>
        </>}

        {section === "signature" && <>
          <h2>Signature</h2>
          <p className="set-lede">Build a branded signature card added under new emails and replies.</p>
          {accounts.length > 1 && <div className="client-seg" role="group" aria-label="Choose mailbox" style={{ marginBottom: 16 }}>
            {accounts.map((a) => (
              <button key={a.id} type="button" aria-pressed={activeSigAccount?.id === a.id} onClick={() => setSigAccountId(a.id)}>
                {a.label !== a.email ? a.label : a.email}
              </button>
            ))}
          </div>}
          {activeSigAccount ? (
            <SignatureEditor key={activeSigAccount.id} accountId={activeSigAccount.id} accountEmail={activeSigAccount.email} owned={ownedBy(activeSigAccount, me)} staffName={staffName} cached={sigCache[activeSigAccount.id]} onCached={cacheSig} onSaved={(text) => onSignature?.(activeSigAccount.id, text)} />
          ) : <p className="muted">Connect a mailbox first to set its signature.</p>}
        </>}

        {section === "team" && <>
          <h2>Team access</h2>
          <p className="set-lede">Choose who on the Kwetu Connect team can read and reply from each shared mailbox.</p>
          <div className="team-stack">
            {accounts.length ? accounts.map((a) => (
              <MailboxSharingPanel key={a.id} account={a} cached={shareCache[a.id]} onCached={cacheShare} onRemoved={() => onAccounts?.(accounts.filter((row) => row.id !== a.id))} />
            )) : <p className="muted">Connect a mailbox first to share it with colleagues.</p>}
          </div>
        </>}

        {section === "appearance" && <>
          <h2>Appearance</h2>
          <p className="set-lede">Applies to Booking Desk on this device.</p>
          <MailThemeCards />
        </>}

        {section === "shortcuts" && <>
          <h2>Keyboard shortcuts</h2>
          <p className="set-lede">Work through the inbox without reaching for the mouse. Letter shortcuts pause while typing.</p>
          <div className="card keys-card"><div className="keys-grid">
            {SHORTCUTS.map(([keys, desc]) => (
              <div className="key-row" key={keys}><span>{desc}</span><kbd>{keys}</kbd></div>
            ))}
          </div></div>
        </>}
      </div></div>
    </div>
  </section>;
}
