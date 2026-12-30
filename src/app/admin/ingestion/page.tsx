import { requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function IngestionPage() {
  await requireAdmin();
  redirect("/admin/sources");
}
