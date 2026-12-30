import { requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function BookingsPage() {
  await requireAdmin();
  redirect("/admin/commerce");
}
