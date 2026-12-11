import { cookies } from "next/headers";
import { MailAppearance } from "@/components/mail/MailTheme";
import "./mail.css";

export const metadata = { title: "Staff mail", robots: { index: false, follow: false } };
export const maxDuration = 60;

// No sign-in check here: layouts do not re-run on navigation, and /mail/sign-in lives under this layout.
// Every /mail page, server action and route handler calls requireStaff itself.
export default async function MailLayout({ children }: { children: React.ReactNode }) {
  const initialGraphite = (await cookies()).get("kca-mail-theme")?.value === "graphite";
  return <MailAppearance className="mail-app" initialGraphite={initialGraphite}>{children}</MailAppearance>;
}
