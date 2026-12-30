import { requireAdmin } from "@/lib/auth";
import { SourceForm } from "@/components/admin/ingestion/source-form";

export default async function NewSourcePage() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Add Event Source</h1>
      <div className="max-w-2xl">
        <SourceForm />
      </div>
    </div>
  );
}
