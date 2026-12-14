import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryStore } from "@/lib/store/memory";

const mocks = vi.hoisted(() => ({
  store: null as MemoryStore | null,
}));

vi.mock("@/lib/auth/server", () => ({ requireStaff: async () => ({ email: "admin@kwetuconnectads.co.ke" }) }));
vi.mock("@/lib/store", () => ({ getStore: () => mocks.store! }));
vi.mock("@/components/manage/ScheduleHours", () => ({ default: () => null }));
vi.mock("@/components/manage/ScheduleTimeline", () => ({ default: () => null }));

import SchedulePage from "./page";

beforeEach(() => {
  mocks.store = new MemoryStore();
});

describe("/manage/schedule date validation", () => {
  it("shows an error alert instead of crashing when query dates are malformed", async () => {
    const html = renderToStaticMarkup(
      await SchedulePage({ searchParams: Promise.resolve({ from: "not-a-date", to: "still-bad" }) }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Screen schedule");
  });
});
