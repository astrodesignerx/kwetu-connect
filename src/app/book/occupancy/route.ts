import { isStaffSession } from "@/lib/auth/server";
import { PUBLIC_BOOKING_OPEN } from "@/lib/public-booking";
import { getStore } from "@/lib/store";
import { StoreError } from "@/lib/store/validation";

export async function GET(request: Request) {
  if (!PUBLIC_BOOKING_OPEN && !(await isStaffSession())) {
    return Response.json({ error: "Not available." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const params = new URL(request.url).searchParams;
  try {
    return Response.json(await getStore().occupancy(params.get("from") ?? "", params.get("to") ?? ""), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return Response.json({ error: error instanceof StoreError ? error.message : "Unable to load busy hours. Please try again." },
      { status: error instanceof StoreError ? 400 : 503 });
  }
}
