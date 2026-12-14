import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryStore } from "@/lib/store/memory";

const mocks = vi.hoisted(() => ({
  store: null as MemoryStore | null,
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/store", () => ({ getStore: () => mocks.store! }));
vi.mock("@/components/workspace/BookHeader", () => ({ default: () => <header data-testid="book-header" /> }));
vi.mock("@/components/booking/BookingQuote", () => ({
  default: ({ today }: { today: string }) => <div data-testid="booking-quote" data-today={today} />,
}));

import BookPage from "./page";
import { GET as getOccupancy } from "./occupancy/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = new MemoryStore();
});

describe("public /book direct access", () => {
  it("renders the booking page without redirecting when no staff session is present", async () => {
    const html = renderToStaticMarkup(await BookPage({ searchParams: Promise.resolve({}) }));
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="book-header"');
    expect(html).toContain('data-testid="booking-quote"');
  });

  it("serves /book/occupancy without requiring a staff session and validates dates", async () => {
    const ok = await getOccupancy(new Request("https://example.test/book/occupancy?from=2026-12-21&to=2026-12-27"));
    expect(ok.status).toBe(200);
    const grid = await ok.json();
    expect(grid).toHaveProperty("1.morning");

    const bad = await getOccupancy(new Request("https://example.test/book/occupancy?from=not-a-date&to=2026-12-27"));
    expect(bad.status).toBe(400);
  });
});
