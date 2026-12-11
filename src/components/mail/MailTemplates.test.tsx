// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  saveTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  send: vi.fn(),
  saveDraft: vi.fn(),
}));

vi.mock("@/app/mail/kca-actions", () => ({
  mailSaveTemplate: mocks.saveTemplate,
  mailDeleteTemplate: mocks.deleteTemplate,
  mailWorkspace: vi.fn(),
  mailWaiting: vi.fn(),
  mailFollowUps: vi.fn(),
  mailClientConversations: vi.fn(),
  mailAssign: vi.fn(),
  mailLinkClient: vi.fn(),
  mailSaveNote: vi.fn(),
}));

vi.mock("@/app/mail/actions", () => ({
  mailSend: mocks.send,
  mailSaveDraft: mocks.saveDraft,
  mailDeleteDraft: vi.fn(),
  mailDraftUploads: vi.fn(),
}));

import { TemplatesView } from "./KcaPanels";
import MailCompose from "./MailCompose";
import { defaultTemplateCard, serializeTemplateCard } from "@/lib/mail/template-card";
import { defaultSignatureCard, serializeSignatureCard } from "@/lib/mail/signature";
import type { Template } from "@/lib/mail/kca-data";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Branded email template designer and composer integration", () => {
  it("designs branded KCA templates, toggles light/dark preview, and opens them in compose", async () => {
    const branded = serializeTemplateCard(
      defaultTemplateCard({
        theme: "spotlight",
        accent: "emerald",
        heading: "Advert approved",
        body: "Ready for air time.",
      }),
    );
    const templates: Template[] = [
      { id: "tpl-1", name: "Advert approved", body: branded, sort_order: 0, created_by: null },
      { id: "tpl-2", name: "Plain reply", body: "Plain quick note.", sort_order: 1, created_by: null },
    ];
    const onUse = vi.fn();

    await act(async () =>
      root.render(<TemplatesView templates={templates} onUpdated={vi.fn()} onUseTemplate={onUse} />),
    );

    expect(host.querySelector(".tpl-kind-pill")?.textContent).toBe("Branded");
    expect(host.textContent).not.toContain('"kca-template"');
    expect(host.querySelector(".tpl-email-render [data-kca-template='spotlight']")).not.toBeNull();

    const darkBtn = Array.from(host.querySelectorAll<HTMLButtonElement>(".sig-surface-seg button")).find(
      (b) => b.textContent === "Dark",
    )!;
    await act(async () => darkBtn.click());
    expect(host.querySelector(".tpl-email-stage")?.getAttribute("data-surface")).toBe("dark");

    await act(async () => host.querySelector<HTMLButtonElement>(".tpl-use-btn")!.click());
    expect(onUse).toHaveBeenCalledWith(expect.objectContaining({ id: "tpl-1", name: "Advert approved" }));
  });

  it("inserts a branded template from the MailCompose toolbar and compiles HTML on send", async () => {
    vi.useFakeTimers();
    const card = defaultTemplateCard({
      theme: "quote",
      accent: "gold",
      heading: "Your Eldoret Proposal",
      body: "Here is your campaign quote.",
      ctaLabel: "Open booking",
      ctaUrl: "https://kwetuconnectads.co.ke/book",
    });
    const templates: Template[] = [
      { id: "tpl-q", name: "Proposal", body: serializeTemplateCard(card), sort_order: 0, created_by: null },
    ];
    const sig = serializeSignatureCard({
      ...defaultSignatureCard("sales@kwetuconnectads.co.ke", "Victoria Ngeny"),
      role: "Sales Lead",
    });

    mocks.saveDraft.mockResolvedValue({
      ok: true,
      data: {
        id: "draft-1",
        owner_email: "staff@kwetuconnectads.co.ke",
        mailbox_id: "mb-1",
        data: { title: "New email", to: "client@test", cc: "", subject: "Quote", body: "Body", uploadIds: [] },
        row_version: 1,
        created_at: "2026-12-11T00:00:00Z",
        updated_at: "2026-12-11T00:00:00Z",
        send_state: "draft",
        send_hash: null,
      },
    });
    mocks.send.mockResolvedValue({ ok: true, data: true });

    await act(async () =>
      root.render(
        <MailCompose
          accountId="mb-1"
          from="sales@kwetuconnectads.co.ke"
          draft={{ title: "New email", to: "client@test", cc: "", subject: "" }}
          templates={templates}
          signature={sig}
          onSent={vi.fn()}
          onClose={vi.fn()}
        />,
      ),
    );

    const menuButtons = Array.from(host.querySelectorAll<HTMLButtonElement>(".tpl-pick-dropdown button"));
    const proposalBtn = menuButtons.find((b) => b.textContent?.includes("Proposal"))!;
    await act(async () => proposalBtn.click());

    expect(host.querySelector(".compose-brand-bar")?.textContent).toContain("quote");
    expect(host.querySelector<HTMLInputElement>('input[name="subject"]')?.value).toBe("Your Eldoret Proposal");
    expect(host.querySelector<HTMLTextAreaElement>('textarea[name="body"]')?.value).toBe("Here is your campaign quote.");

    await act(async () => {
      host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5200);
    });

    expect(mocks.send).toHaveBeenCalledOnce();
    const payload = mocks.send.mock.calls[0][0];
    expect(payload.html).toContain('data-kca-template="quote"');
    expect(payload.html).toContain("Your Eldoret Proposal");
    expect(payload.html).toContain("Here is your campaign quote.");
    expect(payload.html).toContain("Victoria Ngeny");
    expect(payload.html).toContain("https://kwetuconnectads.co.ke/images/kca-mail-mark.png");
  });
});
