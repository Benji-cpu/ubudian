import { requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function SubscribersPage() {
  await requireAdmin();
  redirect("/admin/community");
}
