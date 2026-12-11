import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore, isMemoryMode } from "@/lib/store";

export async function authClient() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => { try { items.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* Proxy refreshes cookies before Server Components render. */ } },
    },
  });
}

const verifiedStaffEmail = cache(async (): Promise<string | null> => {
  try {
    const auth = await authClient();
    const { data: { user }, error } = await auth.auth.getUser();
    if (error || !user?.email) return null;
    return (await getStore().isStaff(user.email)) ? user.email : null;
  } catch {
    return null;
  }
});

/** The signed-in staff email, or null. Never redirects, so a sign-in page can send a signed-in person on. */
export async function signedInStaff(): Promise<string | null> {
  if (isMemoryMode()) return null;
  return verifiedStaffEmail();
}
/** True when the request belongs to a signed-in staff member (or active demo cookie in memory mode). */
export async function isStaffSession(): Promise<boolean> {
  if (isMemoryMode()) {
    return (await cookies()).get("kca_demo")?.value === "1";
  }
  return (await verifiedStaffEmail()) !== null;
}
export async function requireStaff(returnTo: "/manage" | "/mail" = "/manage"): Promise<{ email: string }> {
  const signIn = returnTo === "/mail" ? "/mail/sign-in" : "/manage/sign-in";
  if (isMemoryMode()) {
    if (returnTo === "/mail" && process.env.NODE_ENV === "development") return { email: "demo@kca.local" };
    if ((await cookies()).get("kca_demo")?.value !== "1") redirect(signIn);
    return { email: "demo@kca.local" };
  }
  const email = await verifiedStaffEmail();
  if (!email) redirect(signIn);
  return { email };
}
