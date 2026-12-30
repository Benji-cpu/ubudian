import { requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function TrustedSubmittersPage() {
  await requireAdmin();
  redirect("/admin/community");
}
