import { redirect } from "next/navigation";

/** Settings live inside the desk at /mail?view=settings, so Back and Forward work across them. This keeps old links working. */
export default function SettingsPage() {
  redirect("/mail?view=settings");
}
