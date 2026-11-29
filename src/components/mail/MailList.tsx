"use client";
import { useLayoutEffect, useRef } from "react";
import type { MessageRow, MailAction } from "@/app/mail/actions";
import MailIcon, { type MailIconName } from "./MailIcon";
import { conversationKey } from "@/lib/mail/kca";
import { avatarTone, dayGroup, initials, listTime, money, senderName, shortWhen, stageLabel, stageTone, waitingFor } from "./mail-format";
export const rowKey = (m: Pick<MessageRow,"mailbox"|"uid"> & {accountId?:string}) => `${m.accountId ? m.accountId + ":" : ""}${m.mailbox}:${m.uid}`;
type Party = (m: MessageRow) => string;
const noParty: Party = () => "";
/** Which conversation a row belongs to: its mailbox, subject and other party. */
export const conversationOf = (m: MessageRow, party: Party = noParty) => `${(m as MessageRow & {accountId?:string}).accountId ?? ""}:${conversationKey(m.subject, party(m))}`;
/** One row per conversation: the first (newest) message of each. The list and J / K share it. */
export function threadRows<T extends MessageRow>(items: T[], party: Party = noParty): T[] {
  const seen = new Set<string>();
  return items.filter((m) => {
    const identity = conversationOf(m, party);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}
export type GroupOptions = { inbox: boolean; waitingKeys?: Set<string>; party?: Party; returned?: (m: MessageRow) => boolean; now?: Date };
const FIRST = ["Back from snooze", "Needs your reply"];
/** The headed groups in the order the list shows them. J and K walk `listGroups(...).flatMap(([, rows]) => rows)`. */
export function listGroups<T extends MessageRow>(items: T[], { inbox, waitingKeys, party, returned, now = new Date() }: GroupOptions): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const m of threadRows(items, party)) {
    const g = inbox && returned?.(m) ? "Back from snooze" : inbox && waitingKeys ? waitingKeys.has(rowKey(m)) ? "Needs your reply" : "Other mail" : dayGroup(m.date, now);
    groups.set(g, [...(groups.get(g) ?? []), m]);
  }
  const rank = (g: string) => FIRST.includes(g) ? FIRST.indexOf(g) : FIRST.length;
  return [...groups].sort(([a], [b]) => rank(a) - rank(b));
}
type Placed = { top: number; left: number; width: number; height: number; el: HTMLElement };
const motionAllowed = () => typeof matchMedia === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
/**
 * Small changes to the list move instead of jumping: a row that leaves (archived, moved, deleted) fades out
 * where it was while the rows below slide up into its place, and rows pushed down by new mail slide down.
 * A new folder, filter or page is a different list, so it simply appears.
 */
function useListMotion() {
  const box = useRef<HTMLDivElement>(null), rows = useRef(new Map<string, HTMLElement>()), placed = useRef(new Map<string, Placed>());
  useLayoutEffect(() => {
    const list = box.current, before = placed.current;
    if (!list) { placed.current = new Map(); return; }
    const frame = list.getBoundingClientRect(), now = new Map<string, Placed>();
    for (const [key, el] of rows.current) {
      const r = el.getBoundingClientRect();
      now.set(key, { top: r.top - frame.top + list.scrollTop - list.clientTop, left: r.left - frame.left - list.clientLeft, width: r.width, height: r.height, el });
    }
    placed.current = now;
    if (!before.size || !motionAllowed() || typeof list.animate !== "function") return;
    const kept = [...now.keys()].filter((key) => before.has(key)), gone = [...before.keys()].filter((key) => !now.has(key));
    if (!kept.length || kept.length < before.size / 2) return;
    for (const key of kept) {
      const shift = before.get(key)!.top - now.get(key)!.top;
      if (Math.abs(shift) > 1) now.get(key)!.el.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,0,0,1)" });
    }
    for (const key of gone.slice(0, 12)) {
      const was = before.get(key)!;
      if (was.top + was.height < list.scrollTop || was.top > list.scrollTop + list.clientHeight) continue;
      const ghost = was.el.cloneNode(true) as HTMLElement;
      ghost.classList.add("row-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, { position: "absolute", top: `${was.top}px`, left: `${was.left}px`, width: `${was.width}px`, height: `${was.height}px`, margin: "0" });
      list.appendChild(ghost);
      ghost.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-16px) scale(.98)" }], { duration: 180, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).finished.catch(() => undefined).finally(() => ghost.remove());
    }
  });
  const rowRef = (key: string) => (el: HTMLDivElement | null) => { if (el) rows.current.set(key, el); else rows.current.delete(key); };
  return { box, rowRef };
}
export type RowMarks = { draft?: boolean; snoozedUntil?: string | null };
export type RowContext = { business?: string; stage?: string; priceKes?: number };
export default function MailList({items, selected, sentFolder, inbox, loading, error, hasMore, onOpen, onMore, onRetry, selectedKeys = [], onSelect, onAct, business, rowContext, assignment, waitingKeys, empty, party, returned, marks, now: clock, folderAction}: {
  items:MessageRow[]; selected:string|null; sentFolder:boolean; inbox:boolean; loading:boolean; error:string|null; hasMore:boolean;
  onOpen:(m:MessageRow)=>void; onMore:()=>void; onRetry:()=>void; selectedKeys?:string[]; onSelect?:(m:MessageRow,range:boolean)=>void; onAct?:(m:MessageRow,action:MailAction)=>void;
  business?:(m:MessageRow)=>string; rowContext?:(m:MessageRow)=>RowContext|null; assignment?:(m:MessageRow)=>string; waitingKeys?:Set<string>; empty?:{title:string;detail?:string};
  party?:Party; returned?:(m:MessageRow)=>boolean; marks?:(m:MessageRow)=>RowMarks; now?:number;
  folderAction?: { label: string; action: MailAction };
}) {
  const { box, rowRef } = useListMotion();
  const olderButton = hasMore && <button type="button" className="btn line mail-more" onClick={onMore} disabled={loading}>{loading ? "Loading" : "Show older"}</button>;
  if(error && !items.length) return <div className="empty-state" role="alert"><div><p>{error}</p><button type="button" className="btn line" onClick={onRetry}>Try again</button></div></div>;
  if(!items.length) return loading ? <div className="list-scroll" aria-label="Loading mail" aria-busy="true">{Array.from({length:6},(_,i)=><div key={i} className="mg-mail-skeleton"><span/><span/><span/></div>)}</div> : <div className="empty-state"><div><b>{hasMore ? "No matches on this page" : empty?.title ?? "No conversations"}</b>{hasMore ? olderButton : empty?.detail && <p>{empty.detail}</p>}</div></div>;
  const now=clock ? new Date(clock) : new Date(), ordered=listGroups(items,{inbox,waitingKeys,party,returned,now});
  return <div className="list-scroll" ref={box} aria-busy={loading}>{ordered.map(([group,rows])=><section key={group} aria-label={group}><h3 className="group-h"><span>{group}</span><span className="mono">{rows.length}</span></h3>{rows.map((m)=>{
    const person=sentFolder ? m.to[0] ? senderName(m.to[0]) : "No recipient" : senderName(m.from), key=rowKey(m);
    const waiting=inbox && (!waitingKeys || waitingKeys.has(key)) ? waitingFor(m.date,m.answered,m.from.address,now) : null;
    const assigned = assignment?.(m);
    const ctx = rowContext?.(m);
    const client = ctx?.business || business?.(m) || "";
    const stage = ctx?.stage;
    const priceKes = ctx?.priceKes;
    const mark = marks?.(m) ?? {};
    const snippet = m.snippet?.trim();
    const recipients = [...m.to.map((recipient) => recipient.address), ...m.to.map(senderName)];
    const repeatsRecipient = snippet && [...recipients, m.to.map(senderName).join(", ")]
      .some((value) => value.trim().toLowerCase() === snippet.toLowerCase());
    const avatarSeed = client || person || m.from.address;
    const avatarText = client ? initials(client, "") : initials(sentFolder ? m.to[0]?.name ?? "" : m.from.name, sentFolder ? m.to[0]?.address ?? "" : m.from.address);
    const hasMeta = !!(stage || priceKes || (!ctx?.business && client) || m.thread > 1 || m.flagged || waiting || assigned || mark.draft || mark.snoozedUntil || folderAction);
    return <div key={key} ref={rowRef(key)} className={`row ${!m.seen ? "unread" : ""} ${selectedKeys.includes(key) ? "is-sel" : ""}`} data-unread={!m.seen||undefined} aria-current={selected===key}>
      <button type="button" className="av av-btn" data-tone={avatarTone(avatarSeed)} aria-label={`Select ${m.subject}`} title="Select. Shift-click selects a range." aria-pressed={selectedKeys.includes(key)} onClick={(e)=>onSelect?.(m,e.shiftKey)}>{avatarText}<span className="tick"><MailIcon name="check" size="xs"/></span></button>
      <button type="button" className="row-main" onClick={(e) => e.shiftKey && onSelect ? onSelect(m,true) : onOpen(m)} aria-label={`${person}, ${m.subject}${m.seen ? "" : ", unread"}${m.thread > 1 ? `, ${m.thread} messages` : ""}${mark.draft ? ", draft saved" : ""}`}>
        <span className="row-top">
          <span className="row-who">
            {ctx?.business ? <>
              <span className="row-from">{ctx.business}</span>
              <span className="row-subwho">{sentFolder ? `To ${person}` : person}</span>
            </> : <span className="row-from">{sentFolder ? `To ${person}` : person}</span>}
          </span>
          <time className="row-time mono" dateTime={m.date ?? undefined}>{!m.seen && <i className="udot" aria-hidden="true" />}{listTime(m.date, now)}</time>
        </span>
        <span className="row-subj">{m.subject} {m.hasAttachments && <MailIcon name="clip" size="xs" />}</span>
        {snippet && !repeatsRecipient && <span className="row-snip">{snippet}</span>}
        {hasMeta && <span className="row-foot">
          {stage && <span className={`pill stage ${stageTone(stage)}`}>{stageLabel(stage)}</span>}
          {priceKes ? <span className="pill mute mono">{money(priceKes)}</span> : null}
          {!ctx?.business && client && <span className="row-biz">{client}</span>}
          {mark.draft && <span className="pill info">Draft</span>}
          {mark.snoozedUntil && <span className="pill mute" aria-label={`Snoozed until ${shortWhen(mark.snoozedUntil)}`}><MailIcon name="snooze" size="xs" />{shortWhen(mark.snoozedUntil)}</span>}
          {m.thread > 1 && <span className="pill mute" aria-hidden="true">{m.thread}</span>}
          {m.flagged && <span className="pill gold" aria-label="Starred"><MailIcon name="star" size="xs" filled /></span>}
          {waiting && <span className="pill ember" aria-label={`Waiting ${waiting} for a reply`}><MailIcon name="hourglass" size="xs" />{waiting}</span>}
          {assigned && <span className="assigned-avatar" title={assigned}>{initials(assigned, assigned)}</span>}
        </span>}
      </button>
      {onAct && folderAction ? (
        <div className="row-folder-action">
          <button type="button" className="btn line sm" onClick={() => onAct(m, folderAction.action)}><MailIcon name="inbox" size="xs" />{folderAction.label}</button>
        </div>
      ) : onAct && <div className="row-tools" role="group" aria-label="Quick actions">{([["archive","archive","Archive"],[m.flagged ? "unstar" : "star","star",m.flagged ? "Remove star" : "Star"],["unread","unread","Mark unread"]] as [MailAction,MailIconName,string][]).map(([action,icon,label])=><button key={action} type="button" className={action==="unstar" ? "star-on" : undefined} aria-label={`${label}: ${m.subject}`} onClick={()=>onAct(m,action)}><MailIcon name={icon} size="sm" filled={action==="unstar"}/></button>)}</div>}
    </div>;
  })}</section>)}{error&&<p className="alert" role="alert">{error}</p>}{olderButton}</div>;
}
