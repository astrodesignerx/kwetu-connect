// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MailCompose from "./MailCompose";
import MailSettings from "./MailSettings";
import { parseSignatureCard } from "@/lib/mail/signature";
import {
  mailReadSignature,
  mailSavePersonalSignature,
  mailSaveSignature,
  mailSignatureSettings,
} from "@/app/mail/kca-actions";

vi.mock("@/app/mail/actions", () => ({
  disconnectMailbox: vi.fn(),
  mailAddMember: vi.fn(),
  mailDeleteDraft: vi.fn(),
  mailDraftUploads: vi.fn(),
  mailRemoveMember: vi.fn(),
  mailRename: vi.fn(),
  mailSaveDraft: vi.fn(),
  mailSend: vi.fn(),
  mailSharing: vi.fn(),
}));

vi.mock("@/app/mail/kca-actions", () => ({
  mailReadSignature: vi.fn(),
  mailSavePersonalSignature: vi.fn(),
  mailSaveSignature: vi.fn(),
  mailSignatureSettings: vi.fn(),
}));

function setInput(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  vi.mocked(mailReadSignature).mockResolvedValue({ ok: true, data: "" });
  vi.mocked(mailSignatureSettings).mockResolvedValue({
    ok: true,
    data: { mailbox: "", personal: "", canEditMailbox: true, personalSupported: true },
  });
  vi.mocked(mailSaveSignature).mockImplementation(async (_id, text) => ({ ok: true, data: text }));
  vi.mocked(mailSavePersonalSignature).mockImplementation(async (_id, text) => ({ ok: true, data: text }));
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("builds a branded KCA email signature, previews light and dark, and summarises cleanly in MailCompose", async () => {
  let latestSignature = "";
  await act(async () => {
    root.render(
      <MailSettings
        accounts={[{ id: "acc-1", label: "Bookings", email: "info@kwetuconnectads.co.ke", owner_email: "vngeny@kwetuconnectads.co.ke" }]}
        demo={false}
        me="vngeny@kwetuconnectads.co.ke"
        staffName="Victoria Ngeny"
        onSignature={(_id, sig) => { latestSignature = sig; }}
      />,
    );
  });

  const sigNav = Array.from(host.querySelectorAll<HTMLButtonElement>(".set-nav button")).find((b) => b.textContent?.includes("Signature"))!;
  await act(async () => { sigNav.click(); });

  const nameInput = host.querySelector<HTMLInputElement>('input[placeholder="Victoria Ngeny"]')!;
  const roleInput = host.querySelector<HTMLInputElement>('input[placeholder="Advertising & Bookings Lead"]')!;
  const phoneInput = host.querySelector<HTMLInputElement>('input[placeholder="+254 729 911 021"]')!;

  await act(async () => {
    setInput(nameInput, "Victoria Ngeny");
    setInput(roleInput, "Advertising & Bookings Lead");
    setInput(phoneInput, "+254 729 911 021");
  });

  expect(host.querySelector(".sig-preview-stage")?.getAttribute("data-surface")).toBe("light");
  expect(host.querySelector(".signature-preview-html")?.innerHTML).toContain('src="/images/kca-mail-mark.png"');

  const darkBtn = Array.from(host.querySelectorAll<HTMLButtonElement>(".sig-surface-seg button")).find((b) => b.textContent === "Dark")!;
  await act(async () => { darkBtn.click(); });
  expect(host.querySelector(".sig-preview-stage")?.getAttribute("data-surface")).toBe("dark");

  const saveBtn = host.querySelector<HTMLButtonElement>('.sig-editor-col button.gold')!;
  await act(async () => { saveBtn.click(); });

  expect(mailSaveSignature).toHaveBeenCalledOnce();
  const savedPayload = vi.mocked(mailSaveSignature).mock.calls[0][1];
  expect(parseSignatureCard(savedPayload)).toMatchObject({
    name: "Victoria Ngeny",
    role: "Advertising & Bookings Lead",
    phone: "+254 729 911 021",
  });
  expect(latestSignature).toBe(savedPayload);

  // When passed into MailCompose, the checkbox summary shows readable metadata rather than JSON.
  await act(async () => {
    root.render(
      <MailCompose
        accountId="acc-1"
        from="info@kwetuconnectads.co.ke"
        draft={{ title: "New email", to: "client@example.test", cc: "", subject: "Quote" }}
        signature={latestSignature}
        onSent={() => undefined}
        onClose={() => undefined}
      />,
    );
  });
  const toggleSummary = host.querySelector(".sig-toggle .sig-preview")?.textContent ?? "";
  expect(toggleSummary).toBe("Victoria Ngeny | Advertising & Bookings Lead | +254 729 911 021");
  expect(toggleSummary).not.toContain("{");
});

it("allows shared-mailbox colleagues to save a personal brand signature override", async () => {
  vi.mocked(mailSignatureSettings).mockResolvedValue({
    ok: true,
    data: { mailbox: "Shared default signature", personal: "", canEditMailbox: false, personalSupported: true },
  });

  await act(async () => {
    root.render(
      <MailSettings
        accounts={[{ id: "acc-shared", label: "Info", email: "info@kwetuconnectads.co.ke", owner_email: "owner@kwetuconnectads.co.ke" }]}
        demo={false}
        me="chumz@kwetuconnectads.co.ke"
        staffName="Chumz"
      />,
    );
  });

  const sigNav = Array.from(host.querySelectorAll<HTMLButtonElement>(".set-nav button")).find((b) => b.textContent?.includes("Signature"))!;
  await act(async () => { sigNav.click(); });

  expect(host.querySelector(".sig-preview-note")?.textContent).toContain("shared mailbox default");
  const roleInput = host.querySelector<HTMLInputElement>('input[placeholder="Advertising & Bookings Lead"]')!;
  await act(async () => { setInput(roleInput, "Client Relations"); });

  const saveBtn = host.querySelector<HTMLButtonElement>('.sig-editor-col button.gold')!;
  expect(saveBtn.textContent).toContain("Save personal signature");
  await act(async () => { saveBtn.click(); });

  expect(mailSavePersonalSignature).toHaveBeenCalledOnce();
  expect(parseSignatureCard(vi.mocked(mailSavePersonalSignature).mock.calls[0][1])).toMatchObject({
    name: "Chumz",
    role: "Client Relations",
  });
});
