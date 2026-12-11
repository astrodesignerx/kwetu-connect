"use client";
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { mailSaveDraft, mailSend, mailDraftUploads, mailDeleteDraft } from "@/app/mail/actions";
import type { DraftData, SavedDraft, UploadView } from "@/lib/mail/drafts";
import type { Client } from "@/lib/mail/kca";
import { mailRequest } from "./mail-request";
import { REMIND_DAYS, SHOW_QUICK_REPLIES, avatarTone, fileSize, initials, signatureHtml, splitAddresses, textToHtml } from "./mail-format";
import { signatureSummary } from "@/lib/mail/signature";
import { defaultTemplateCard, isBrandedTemplate, parseTemplateCard, renderBrandedEmailHtml, templatePreviewText, type EmailTemplateAccent, type EmailTemplateCard, type EmailTemplateTheme } from "@/lib/mail/template-card";
import MailIcon from "./MailIcon";
import { holdSend } from "./send-hold";
import type { ReplyKind } from "./MailReader";
import type { Template } from "@/lib/mail/kca-data";

export interface Draft extends Partial<DraftData> { title: string; to: string; cc: string; subject: string; saved?: SavedDraft }

export type ComposeWindowMode = "inline" | "floating" | "expanded" | "minimized";
export type ComposeSnapshot = {
  draftId: string;
  data: DraftData;
  untouched: string;
  version: number;
  stored: boolean;
  notice: string;
  files: UploadView[];
  blocked?: boolean;
  stopped?: boolean;
  error?: string;
  showCc?: boolean;
};
export type MailComposeHandle = {
  insert: (text: string) => void;
  close: () => void;
  focus: () => void;
  pristine: () => boolean;
  snapshot: () => ComposeSnapshot;
};
const LIST_PREFIX = /^(\s*)(?:[-*\u2022]|\d{1,3}[.)])\s+/;
const draftQueues = new Map<string, Promise<SavedDraft | null>>();
const draftVersions = new Map<string, { version: number; stored: boolean }>();

export default function MailCompose({ accountId, from, draft, onSent, onClose, templates = [], clients = [], modes, onHold, signature = "", windowMode, resumeSnapshot, dragOffset, onMove, onPopOut, onMinimize, onToggleExpand, onSummary, onAttention, ref }: { accountId: string; from: string; draft: Draft; onSent: () => void; onClose: () => void; templates?: Template[]; clients?: Client[]; modes?: Partial<Record<ReplyKind,Draft>>; onHold?: (undo:()=>void)=>void; signature?: string; windowMode?: ComposeWindowMode; resumeSnapshot?: ComposeSnapshot; dragOffset?: { x: number; y: number }; onMove?: (offset: { x: number; y: number }) => void; onPopOut?: (snapshot: ComposeSnapshot) => void; onMinimize?: (snapshot: ComposeSnapshot) => void; onToggleExpand?: () => void; onSummary?: (summary: { title: string; status: string }) => void; onAttention?: () => void; ref?: React.Ref<MailComposeHandle> }) {
  const label = useId();
  const [id] = useState(() => resumeSnapshot?.draftId ?? draft.saved?.id ?? crypto.randomUUID());
  const [data, setData] = useState<DraftData>(() => resumeSnapshot?.data ?? { title: draft.title, to: draft.to, cc: draft.cc, subject: draft.subject, body: draft.body ?? "", quoted: draft.quoted, inReplyTo: draft.inReplyTo, references: draft.references, answers: draft.answers, uploadIds: draft.uploadIds ?? [], noSignature: draft.noSignature, remindDays: draft.remindDays, templateCard: draft.templateCard });
  const [holding, setHolding] = useState(false);
  const [showCc, setShowCc] = useState(() => resumeSnapshot?.showCc ?? !!draft.cc);
  const [toFocus, setToFocus] = useState(false);
  const [showBrandPreview, setShowBrandPreview] = useState(false);
  const [editBrandCard, setEditBrandCard] = useState(false);
  const [brandSurface, setBrandSurface] = useState<"light" | "dark">("light");
  const lastTemplateBody = useRef<string>((resumeSnapshot?.data ?? draft).templateCard ? ((resumeSnapshot?.data ?? draft).body ?? "") : "");
  const cancelHold = useRef<(() => boolean) | null>(null);
  const undoHold = useRef<(() => void) | null>(null);
  const [files, setFiles] = useState<UploadView[]>(() => resumeSnapshot?.files ?? []);
  const filesRef = useRef<UploadView[]>(resumeSnapshot?.files ?? []);
  const initialNotice = resumeSnapshot?.notice ?? (draft.saved ? "Draft saved" : "");
  const [notice, setNotice] = useState(initialNotice);
  const noticeRef = useRef(initialNotice);
  const initialError = resumeSnapshot?.error ?? "";
  const [error, setError] = useState(initialError);
  const errorRef = useRef(initialError);
  const [busy, setBusy] = useState(false);
  const initialStopped = Boolean(resumeSnapshot?.stopped || (draft.saved && draft.saved.send_state !== "draft"));
  const [stopped, setStopped] = useState(initialStopped);
  const stoppedRef = useRef(initialStopped);
  const showCcRef = useRef(resumeSnapshot?.showCc ?? !!draft.cc);
  const version = useRef(Math.max(resumeSnapshot?.version ?? draft.saved?.row_version ?? 0, draftVersions.get(id)?.version ?? 0));
  const current = useRef(data);
  const queue = useRef<Promise<SavedDraft | null>>(draftQueues.get(id) ?? Promise.resolve(null));
  const blocked = useRef(Boolean(resumeSnapshot?.blocked || (draft.saved && draft.saved.send_state !== "draft")));
  const locked = useRef(false);
  const alive = useRef(true);
  const body = useRef<HTMLTextAreaElement>(null);
  const toInput = useRef<HTMLInputElement>(null);
  // A reply opened and closed untouched is not kept: nothing is stored until something changes.
  const stored = useRef(Boolean(resumeSnapshot?.stored || draft.saved || draftVersions.get(id)?.stored));
  const [untouched] = useState(() => resumeSnapshot?.untouched ?? JSON.stringify(data));
  const skipFirstSave = useRef(Boolean(resumeSnapshot && resumeSnapshot.notice !== "Saving draft"));
  const pristine = () => !stored.current && !draftVersions.get(id)?.stored && JSON.stringify(current.current) === untouched;
  const captureSnapshot = (): ComposeSnapshot => {
    const synced = draftVersions.get(id);
    return {
      draftId: id,
      data: current.current,
      untouched,
      version: Math.max(version.current, synced?.version ?? 0),
      stored: stored.current || Boolean(synced?.stored),
      notice: noticeRef.current,
      files: filesRef.current,
      blocked: blocked.current,
      stopped: stoppedRef.current,
      error: errorRef.current,
      showCc: showCcRef.current,
    };
  };
  const closing = useRef(false);
  const isSheet = !modes;
  const [localOffset, setLocalOffset] = useState({ x: 0, y: 0 });
  const effectiveOffset = dragOffset ?? localOffset;
  const setMove = (next: { x: number; y: number }) => { if (onMove) onMove(next); else setLocalOffset(next); };
  const drag = useRef<{ startX: number; startY: number; baseX: number; baseY: number; minX: number; maxX: number; minY: number; maxY: number } | null>(null);
  const summaryCb = useRef(onSummary);
  useEffect(() => { summaryCb.current = onSummary; });
  useEffect(() => { alive.current = true; return () => { alive.current = false; cancelHold.current?.(); }; }, []);
  useEffect(() => { summaryCb.current?.({ title: data.subject.trim() || data.title, status: holding ? "Sending..." : notice }); }, [data.subject, data.title, notice, holding]);
  const change = (next: Partial<DraftData>) => {
    const value = { ...current.current, ...next }; current.current = value; setData(value);
    if (!blocked.current) { const nextNotice = pristine() ? "" : "Saving draft"; noticeRef.current = nextNotice; setNotice(nextNotice); }
  };

  // Suggest known booking clients as the user types the current recipient token.
  const suggestions = useMemo(() => {
    if (!toFocus || !clients.length) return [];
    const lastToken = data.to.split(/[,;]/).pop()?.trim().toLowerCase() ?? "";
    if (!lastToken) return [];
    const chosen = new Set(splitAddresses(data.to).map((e) => e.toLowerCase()));
    return clients.filter((c) => {
      const email = c.emails[0];
      if (!email || chosen.has(email.toLowerCase())) return false;
      return `${c.advertiser.business} ${c.advertiser.name} ${email}`.toLowerCase().includes(lastToken);
    }).slice(0, 4);
  }, [clients, data.to, toFocus]);

  function pickClient(client: Client) {
    const email = client.emails[0];
    if (!email) return;
    const parts = data.to.split(/[,;]/);
    parts.pop();
    const prefix = parts.map((p) => p.trim()).filter(Boolean);
    change({ to: [...prefix, email].join(", ") });
    setToFocus(false);
    toInput.current?.focus();
  }

  function insert(text: string) {
    const start = body.current?.selectionStart ?? current.current.body.length, end = body.current?.selectionEnd ?? start;
    change({body:current.current.body.slice(0,start) + text + current.current.body.slice(end)});
    requestAnimationFrame(() => { body.current?.focus(); body.current?.setSelectionRange(start+text.length,start+text.length); });
  }
  function applyTemplate(t: Template) {
    const parsed = parseTemplateCard(t.body);
    if (parsed) {
      const canReplace = !current.current.body.trim() || current.current.body === lastTemplateBody.current;
      const nextBody = canReplace ? parsed.body : current.current.body;
      lastTemplateBody.current = nextBody;
      change({
        templateCard: parsed,
        body: nextBody,
        ...(!current.current.subject.trim() && parsed.heading ? { subject: parsed.heading } : {}),
      });
      requestAnimationFrame(() => body.current?.focus());
    } else {
      insert(t.body);
    }
  }
  function toggleLetterhead() {
    if (current.current.templateCard) {
      setShowBrandPreview(false);
      setEditBrandCard(false);
      change({ templateCard: undefined });
      return;
    }
    const card = defaultTemplateCard({ heading: current.current.subject.trim() || "Campaign update" });
    change({ templateCard: card });
    setEditBrandCard(true);
  }
  function patchBrandCard(part: Partial<EmailTemplateCard>) {
    if (!current.current.templateCard) return;
    change({ templateCard: { ...current.current.templateCard, ...part } });
  }
  /** Formatting is written as text the reader can see, and becomes HTML when the email is sent. */
  function wrap(before: string, after: string, placeholder: string, select?: [number, number]) {
    const el = body.current; if (!el || el.disabled) return;
    const { selectionStart: a, selectionEnd: b, value } = el, chosen = value.slice(a, b) || placeholder;
    change({ body: value.slice(0, a) + before + chosen + after + value.slice(b) });
    const [from, to] = select ?? [a + before.length, a + before.length + chosen.length];
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(from, to); });
  }
  function link() {
    const el = body.current; if (!el) return;
    const a = el.selectionStart, label = el.value.slice(a, el.selectionEnd) || "link text", url = a + label.length + 3;
    wrap("[", "](https://)", "link text", [url, url + 8]);
  }
  function listLines(numbered: boolean) {
    const el = body.current; if (!el || el.disabled) return;
    const { value } = el, start = value.lastIndexOf("\n", el.selectionStart - 1) + 1, endAt = value.indexOf("\n", el.selectionEnd), end = endAt < 0 ? value.length : endAt;
    const lines = value.slice(start, end).split("\n").map((line, i) => line.replace(LIST_PREFIX, "$1").replace(/^(\s*)/, `$1${numbered ? `${i + 1}. ` : "- "}`));
    const next = lines.join("\n");
    change({ body: value.slice(0, start) + next + value.slice(end) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + next.length, start + next.length); });
  }

  function save() {
    const prevQueue = draftQueues.get(id) ?? Promise.resolve(null);
    const nextQueue = prevQueue.then(async () => {
      if (blocked.current) return null;
      const expectedVersion = Math.max(version.current, draftVersions.get(id)?.version ?? 0);
      const result = await mailSaveDraft(id, accountId, expectedVersion, current.current);
      if (!result.ok) {
        blocked.current = true;
        if (alive.current) { setStopped(true); stoppedRef.current = true; setError(result.error); errorRef.current = result.error; setNotice("Draft not saved"); noticeRef.current = "Draft not saved"; }
        return null;
      }
      version.current = result.data.row_version;
      stored.current = true;
      draftVersions.set(id, { version: result.data.row_version, stored: true });
      if (alive.current) { setNotice("Draft saved"); noticeRef.current = "Draft saved"; }
      return result.data;
    }).catch(() => {
      blocked.current = true;
      if (alive.current) {
        const msg = "The draft could not be saved. Keep this window open and copy your message before reloading.";
        setStopped(true); stoppedRef.current = true; setError(msg); errorRef.current = msg;
      }
      return null;
    }).finally(() => {
      if (draftQueues.get(id) === nextQueue) draftQueues.delete(id);
    });
    draftQueues.set(id, nextQueue);
    queue.current = nextQueue;
    return nextQueue;
  }
  useEffect(() => {
    if (skipFirstSave.current) { skipFirstSave.current = false; return; }
    if (pristine()) return;
    const timer = setTimeout(() => { if (!locked.current) void save(); }, 650);
    return () => clearTimeout(timer);
    // A save reads the latest form and serialises behind any earlier save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  useEffect(() => {
    if (!draft.uploadIds?.length || filesRef.current.length === draft.uploadIds.length) return;
    void mailRequest(mailDraftUploads(id, draft.uploadIds)).then((r) => {
      if (r.ok) { filesRef.current = r.data; setFiles(r.data); }
      else { errorRef.current = r.error; setError(r.error); }
    });
  }, [draft.uploadIds, id]);

  async function close() {
    if (busy || closing.current) return;
    if (blocked.current || pristine()) { draftVersions.delete(id); onClose(); return; }
    closing.current = true; setBusy(true); locked.current = true;
    const result = await save();
    if (result) { draftVersions.delete(id); onClose(); }
    else { closing.current = false; setBusy(false); locked.current = false; onAttention?.(); }
  }
  useImperativeHandle(ref, () => ({
    insert,
    close: () => { void close(); },
    focus: () => { if (!current.current.to.trim()) toInput.current?.focus(); else body.current?.focus(); },
    pristine,
    snapshot: captureSnapshot,
  }));
  function startDrag(e: React.PointerEvent<HTMLElement>) {
    if (windowMode !== "floating" || e.button !== 0) return;
    if ((e.target as Element | null)?.closest("button, input, select, textarea, a, label, summary")) return;
    const rect = e.currentTarget.closest(".compose-pop, form")?.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const pad = 48;
    const minX = rect ? -(rect.right - pad) + effectiveOffset.x : -400;
    const maxX = rect ? (vw - pad - rect.left) + effectiveOffset.x : 400;
    const minY = rect ? -(rect.top - 8) + effectiveOffset.y : -400;
    const maxY = rect ? (vh - pad - rect.top) + effectiveOffset.y : 200;
    drag.current = { startX: e.clientX, startY: e.clientY, baseX: effectiveOffset.x, baseY: effectiveOffset.y, minX, maxX, minY, maxY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function moveDrag(e: React.PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    setMove({ x: clamp(d.baseX + e.clientX - d.startX, d.minX, d.maxX), y: clamp(d.baseY + e.clientY - d.startY, d.minY, d.maxY) });
  }
  function endDrag(e: React.PointerEvent<HTMLElement>) {
    if (!drag.current) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  async function attach(picked: File[]) {
    if (picked.some((f) => f.size > 4 * 1024 * 1024)) { const msg = "Each attachment can be up to 4 MB."; errorRef.current = msg; setError(msg); return; }
    if (current.current.uploadIds.length + picked.length > 10) { const msg = "Choose up to ten attachments."; errorRef.current = msg; setError(msg); return; }
    setBusy(true); locked.current = true; errorRef.current = ""; setError("");
    try {
      if (!await save()) return;
      for (const file of picked) {
        const form = new FormData(); form.set("file", file); form.set("draftId", id);
        const response = await fetch("/mail/upload", { method: "POST", body: form });
        if (!response.ok) throw new Error(await response.text());
        const upload = await response.json() as UploadView;
        change({ uploadIds: [...current.current.uploadIds, upload.id] });
        setFiles((old) => { const next = [...old, upload]; filesRef.current = next; return next; });
      }
      await save();
    } catch (e) { const msg = e instanceof Error ? e.message : "The attachment could not be uploaded."; errorRef.current = msg; setError(msg); }
    finally { setBusy(false); locked.current = false; }
  }
  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || blocked.current) return;
    errorRef.current = ""; setError("");
    if (!data.body.trim() && !data.quoted) { const msg = "Write a message first."; errorRef.current = msg; setError(msg); return; }
    locked.current = true; setBusy(true);
    try {
      const row = await save();
      if (!row) return;
      setHolding(true);
      const released = await new Promise<boolean>((resolve) => {
        cancelHold.current = holdSend(() => resolve(alive.current));
        const undo = () => { if (cancelHold.current?.()) { setHolding(false); resolve(false); noticeRef.current = "Send cancelled. Draft saved"; setNotice("Send cancelled. Draft saved"); body.current?.focus(); } };
        undoHold.current = undo;
        onHold?.(undo);
      });
      setHolding(false); undoHold.current = null;
      if (!released) return;
      const value = current.current;
      const sig = value.noSignature ? "" : signatureHtml(signature);
      const bodyHtml = value.templateCard
        ? renderBrandedEmailHtml(value.templateCard, value.body, { signatureHtml: sig })
        : textToHtml(value.body) + sig;
      const html = bodyHtml + (value.quoted ?? "");
      const result = await mailSend({ accountId, draftId: id, expectedVersion: row.row_version, to: splitAddresses(value.to), cc: splitAddresses(value.cc), subject: value.subject, html, inReplyTo: value.inReplyTo, references: value.references, answers: value.answers, uploadIds: value.uploadIds, remindDays: value.remindDays });
      if (result.ok) { draftVersions.delete(id); onSent(); }
      else { errorRef.current = result.error; setError(result.error); if (/already started|could not be confirmed/.test(result.error)) { blocked.current = true; stoppedRef.current = true; setStopped(true); } }
    } catch { blocked.current = true; stoppedRef.current = true; setStopped(true); const msg = "Sending could not be confirmed. Check Sent before creating another email."; errorRef.current = msg; setError(msg); }
    finally { setBusy(false); locked.current = false; }
  }
  async function discard() {
    if (busy || blocked.current) return;
    setBusy(true); locked.current = true;
    await (draftQueues.get(id) ?? queue.current);
    if (!stored.current && !draftVersions.get(id)?.stored) { draftVersions.delete(id); onClose(); return; }
    const row = await save();
    if (row) { const result = await mailDeleteDraft(id, row.row_version); if (result.ok) { draftVersions.delete(id); onClose(); return; } errorRef.current = result.error; setError(result.error); }
    setBusy(false); locked.current = false;
  }
  const readOnly = busy || stopped;
  const formStyle = !onMove && windowMode === "floating" && (effectiveOffset.x || effectiveOffset.y) ? { transform: `translate(${effectiveOffset.x}px, ${effectiveOffset.y}px)` } : undefined;
  return <form className={`dock open mg-mail-compose ${isSheet ? "compose-sheet" : windowMode === "inline" ? "compose-reply-inline" : "compose-reply-pop"} ${windowMode ? `compose-win-${windowMode}` : ""}`} style={formStyle} aria-labelledby={label} onSubmit={send} onKeyDown={(e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.requestSubmit(); }
    else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.target === body.current && ["b", "i"].includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === "b") wrap("**", "**", "bold text"); else wrap("*", "*", "italic text"); }
    // Escape saves and closes from any field. Handling it here also stops a modal from closing twice.
    else if (e.key === "Escape" && !holding) { e.preventDefault(); e.stopPropagation(); void close(); }
  }}>
    <header className="dock-top" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <h2 className={isSheet ? "sheet-title" : "sr"} id={label}>{draft.saved && isSheet ? "Draft" : data.title}</h2>
      {modes && <div className="seg" role="group" aria-label="Reply type">{(["reply","replyAll","forward"] as const).map((kind) => <button type="button" key={kind} disabled={readOnly} aria-pressed={data.title === modes[kind]?.title} onClick={() => {const next=modes[kind];if(next) change({...next,body:current.current.body,uploadIds:current.current.uploadIds});}}>{kind === "replyAll" ? "Reply all" : kind === "forward" ? "Forward" : "Reply"}</button>)}</div>}
      {!isSheet && <span className="dock-from">From <b className="mono">{from}</b></span>}
      <div className="dock-win-actions">
        {windowMode === "inline" && onPopOut && <button type="button" className="btn ghost icon" disabled={busy} onClick={() => { setMove({ x: 0, y: 0 }); onPopOut(captureSnapshot()); }} aria-label="Pop out" title="Pop out to window"><MailIcon name="ext" size="sm" /></button>}
        {onMinimize && <button type="button" className="btn ghost icon" disabled={busy} onClick={() => { setMove({ x: 0, y: 0 }); onMinimize(captureSnapshot()); }} aria-label="Minimise" title="Minimise to tab"><MailIcon name="minus" size="sm" /></button>}
        {windowMode !== "inline" && onToggleExpand && <button type="button" className="btn ghost icon" disabled={busy} onClick={() => { setMove({ x: 0, y: 0 }); onToggleExpand(); }} aria-label={windowMode === "expanded" ? "Restore window size" : "Expand window"} title={windowMode === "expanded" ? "Restore window size" : "Expand window"}><MailIcon name={windowMode === "expanded" ? "shrink" : "expand"} size="sm" /></button>}
        <button type="button" className="btn ghost icon" disabled={busy} onClick={() => void close()} aria-label="Save and close" title="Save and close"><MailIcon name="x" size="sm" /></button>
      </div>
    </header>
    {draft.saved && draft.saved.send_state !== "draft" && <p className="alert" role="alert">Sending was already started. Check Sent before creating another email. This copy cannot be sent again.</p>}
    {isSheet ? <>
      <div className="frow frow-static"><span className="flabel">From</span><span className="from-pill"><span className="av" data-tone="amber">{initials("", from)}</span><span className="mono">{from}</span></span></div>
      <div className="frow">
        <label htmlFor={`${label}-to`} className="flabel">To</label>
        <input ref={toInput} id={`${label}-to`} name="to" aria-label="To" placeholder="Name, business or email" value={data.to} required disabled={readOnly} autoComplete="off" autoFocus={!data.to} data-autofocus={!data.to || undefined} onFocus={() => setToFocus(true)} onBlur={() => setTimeout(() => setToFocus(false), 150)} onChange={(e) => change({to:e.target.value})}/>
        {!showCc && <button type="button" className="frow-toggle" onClick={() => { showCcRef.current = true; setShowCc(true); }}>Cc</button>}
      </div>
      {suggestions.length > 0 && <div className="compose-suggest" role="listbox" aria-label="Matching clients">{suggestions.map((c) => (
        <button key={c.id} type="button" onMouseDown={(e) => { e.preventDefault(); pickClient(c); }}>
          <span className="av" data-tone={avatarTone(c.advertiser.business)}>{initials(c.advertiser.business, "")}</span>
          <span><b>{c.advertiser.name}</b>, {c.advertiser.business}</span>
          <small className="mono">{c.emails[0]}</small>
        </button>
      ))}</div>}
      {showCc && <div className="frow"><label htmlFor={`${label}-cc`} className="flabel">Copy</label><input id={`${label}-cc`} name="cc" placeholder="Additional recipients" value={data.cc} disabled={readOnly} autoComplete="off" onChange={(e) => change({cc:e.target.value})}/></div>}
      <div className="frow"><label htmlFor={`${label}-sub`} className="flabel">Subject</label><input id={`${label}-sub`} name="subject" placeholder="What is it about?" maxLength={300} value={data.subject} disabled={readOnly} onChange={(e) => change({subject:e.target.value})}/></div>
    </> : <>
      <label className="dock-to">To<input ref={toInput} name="to" aria-label="To" value={data.to} required disabled={readOnly} autoComplete="off" onChange={(e) => change({to:e.target.value})}/></label>
      <details className="compose-addresses" open={data.title === "Forward" || data.title === "Reply all"}><summary>Recipients and subject</summary><label>Copy<input name="cc" value={data.cc} disabled={readOnly} autoComplete="off" onChange={(e) => change({cc:e.target.value})}/></label><label>Subject<input name="subject" maxLength={300} value={data.subject} disabled={readOnly} onChange={(e) => change({subject:e.target.value})}/></label></details>
    </>}
    <div className="fmt-bar" role="toolbar" aria-label="Formatting">
      <button type="button" className="btn ghost icon" disabled={readOnly} aria-label="Bold" title="Bold  Ctrl B" onMouseDown={(e) => e.preventDefault()} onClick={() => wrap("**","**","bold text")}><MailIcon name="bold" size="sm" /></button>
      <button type="button" className="btn ghost icon" disabled={readOnly} aria-label="Italic" title="Italic  Ctrl I" onMouseDown={(e) => e.preventDefault()} onClick={() => wrap("*","*","italic text")}><MailIcon name="italic" size="sm" /></button>
      <button type="button" className="btn ghost icon" disabled={readOnly} aria-label="Link" title="Link" onMouseDown={(e) => e.preventDefault()} onClick={link}><MailIcon name="link" size="sm" /></button>
      <button type="button" className="btn ghost icon" disabled={readOnly} aria-label="Bulleted list" title="Bulleted list" onMouseDown={(e) => e.preventDefault()} onClick={() => listLines(false)}><MailIcon name="list" size="sm" /></button>
      <button type="button" className="btn ghost icon" disabled={readOnly} aria-label="Numbered list" title="Numbered list" onMouseDown={(e) => e.preventDefault()} onClick={() => listLines(true)}><MailIcon name="numbers" size="sm" /></button>
      <details className="menu-wrap compose-tpl-menu">
        <summary className="btn ghost sm tpl-pick-btn" aria-label="Insert email template" title="Apply an email template or KCA letterhead"><MailIcon name="templates" size="xs" /><span>Template</span><MailIcon name="down" size="xs" /></summary>
        <div className="menu tpl-pick-dropdown" role="menu" aria-label="Email templates">
          <button type="button" role="menuitem" disabled={readOnly} onClick={(e) => { e.currentTarget.closest("details")?.removeAttribute("open"); toggleLetterhead(); }}>
            <MailIcon name="compose" size="xs" />
            <span>{data.templateCard ? "Remove branded design" : "Wrap in KCA letterhead"}</span>
          </button>
          {templates.length > 0 && <hr />}
          {templates.map((t) => {
            const branded = isBrandedTemplate(t.body);
            return <button key={t.id} type="button" role="menuitem" disabled={readOnly} onClick={(e) => { e.currentTarget.closest("details")?.removeAttribute("open"); applyTemplate(t); }}>
              <span className="tpl-pick-item">
                <b>{t.name}{branded && <span className="pill mute tpl-kind-pill">Branded</span>}</b>
                <small>{templatePreviewText(t.body).slice(0, 72)}</small>
              </span>
            </button>;
          })}
        </div>
      </details>
    </div>
    {data.templateCard && <div className="compose-brand-wrap">
      <div className="compose-brand-bar">
        <span className="pill stage stage-paid">{data.templateCard.theme}</span>
        <b className="compose-brand-title">{data.templateCard.heading || "Branded KCA email"}</b>
        <div className="compose-brand-actions">
          <button type="button" className="btn ghost sm" aria-pressed={showBrandPreview} onClick={() => setShowBrandPreview((v) => !v)}><MailIcon name="eye" size="xs" />Preview</button>
          <button type="button" className="btn ghost sm" aria-pressed={editBrandCard} disabled={readOnly} onClick={() => setEditBrandCard((v) => !v)}>Edit design</button>
          <button type="button" className="btn ghost sm" disabled={readOnly} onClick={() => { setShowBrandPreview(false); setEditBrandCard(false); change({ templateCard: undefined }); }}>Remove</button>
        </div>
      </div>
      {editBrandCard && <div className="compose-brand-edit">
        <label className="field"><span>Layout</span><select value={data.templateCard.theme} disabled={readOnly} onChange={(e) => patchBrandCard({ theme: e.target.value as EmailTemplateTheme })}><option value="letterhead">Letterhead</option><option value="spotlight">Spotlight</option><option value="quote">Quote card</option><option value="minimal">Minimal</option></select></label>
        <label className="field"><span>Colour</span><select value={data.templateCard.accent} disabled={readOnly} onChange={(e) => patchBrandCard({ accent: e.target.value as EmailTemplateAccent })}><option value="gold">Gold</option><option value="emerald">Emerald</option><option value="obsidian">Obsidian</option></select></label>
        <label className="field"><span>Header tag</span><input type="text" maxLength={80} value={data.templateCard.eyebrow} disabled={readOnly} onChange={(e) => patchBrandCard({ eyebrow: e.target.value })} /></label>
        <label className="field"><span>Greeting</span><input type="text" maxLength={100} value={data.templateCard.greeting} disabled={readOnly} onChange={(e) => patchBrandCard({ greeting: e.target.value })} /></label>
        <label className="field sig-field-full"><span>Headline</span><input type="text" maxLength={140} value={data.templateCard.heading} disabled={readOnly} onChange={(e) => patchBrandCard({ heading: e.target.value })} /></label>
        <label className="field"><span>Button text</span><input type="text" maxLength={60} value={data.templateCard.ctaLabel} disabled={readOnly} onChange={(e) => patchBrandCard({ ctaLabel: e.target.value })} /></label>
        <label className="field"><span>Button link</span><input type="text" maxLength={240} value={data.templateCard.ctaUrl} disabled={readOnly} onChange={(e) => patchBrandCard({ ctaUrl: e.target.value })} /></label>
      </div>}
      {showBrandPreview && <div className="compose-brand-preview">
        <div className="compose-brand-prev-head">
          <span>Card preview</span>
          <div className="client-seg sig-surface-seg" role="group" aria-label="Compose card preview background">
            <button type="button" aria-pressed={brandSurface === "light"} onClick={() => setBrandSurface("light")}>Light</button>
            <button type="button" aria-pressed={brandSurface === "dark"} onClick={() => setBrandSurface("dark")}>Dark</button>
          </div>
        </div>
        <div className="sig-preview-stage tpl-email-stage" data-surface={brandSurface}>
          <div className="tpl-email-render" dangerouslySetInnerHTML={{ __html: renderBrandedEmailHtml(data.templateCard, data.body, { preview: true, signatureHtml: data.noSignature ? "" : signatureHtml(signature, { logoUrl: "/images/kca-mail-mark.png" }) }) }} />
        </div>
      </div>}
    </div>}
    <label className="sr" htmlFor={`${label}-body`}>Message</label><textarea id={`${label}-body`} ref={body} name="body" aria-label="Message" placeholder={isSheet ? "Write your message" : "Write your reply"} rows={isSheet ? 7 : windowMode === "inline" ? 3 : 4} maxLength={500000} value={data.body} disabled={readOnly} onChange={(e) => change({body:e.target.value})} autoFocus={!isSheet || !!data.to} data-autofocus={!isSheet || !!data.to || undefined}/>
    {signature.trim() && <label className="sig-toggle"><input type="checkbox" checked={!data.noSignature} disabled={readOnly} onChange={(e) => change({ noSignature: !e.target.checked || undefined })} /><span>Signature</span><span className="sig-preview">{signatureSummary(signature)}</span></label>}
    {data.quoted && <p className="compose-quote-note">The earlier message is included below yours.{data.title === "Forward" ? " Attach any files you want to forward." : ""}</p>}
    {SHOW_QUICK_REPLIES && !!templates.length && <div className="qr-row"><span>Quick replies</span>{templates.map((t)=><button type="button" className="qr" key={t.id} disabled={readOnly} onClick={()=>insert(t.body)}>{t.name}</button>)}</div>}
    {!!data.uploadIds.length && <ul className="compose-files" aria-label="Attached files">{data.uploadIds.map((uploadId)=>{const f=files.find((x)=>x.id===uploadId);return <li key={uploadId}>{f?.file_name??"Attachment"} ({f?fileSize(f.size_bytes):"unavailable"}) <button type="button" disabled={readOnly} onClick={()=>change({uploadIds:current.current.uploadIds.filter((x)=>x!==uploadId)})}>Remove</button></li>;})}</ul>}
    {error && <p className="alert" role="alert">{error}</p>}
    <footer className="dock-foot"><label className="btn ghost icon" title="Attach a file"><MailIcon name="clip"/><span className="sr">Attach files</span><input className="sr" type="file" multiple disabled={readOnly} onChange={(e)=>{const picked=Array.from(e.target.files??[]);e.target.value="";void attach(picked);}}/></label><label className="remind-pick" title="List this conversation under No reply yet if nobody answers"><MailIcon name="bell" size="sm" /><span className="sr">Remind me if no reply</span><select value={data.remindDays ?? 0} disabled={readOnly} onChange={(e) => change({ remindDays: Number(e.target.value) || undefined })}><option value={0}>No reminder</option>{REMIND_DAYS.map(([days, name]) => <option key={days} value={days}>Remind me {name.toLowerCase()}</option>)}</select></label><small className="saved" role="status">{notice || (isSheet ? "Draft saves as you type" : "")}</small>{holding ? <button type="button" className="btn line sm" onClick={()=>undoHold.current?.()}>Undo send</button> : <button type="button" className="btn ghost sm" onClick={()=>void discard()} disabled={readOnly}>Discard</button>}<button type="submit" className="btn send-btn sm" disabled={readOnly}>{holding ? "Sending in 5 seconds" : busy ? "Please wait" : <>Send<MailIcon name="sent" size="xs" /></>}<kbd>Ctrl Enter</kbd></button></footer>
  </form>;
}
