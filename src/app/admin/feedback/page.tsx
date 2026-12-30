import { requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function FeedbackPage() {
  await requireAdmin();
  redirect("/admin/community");
}
