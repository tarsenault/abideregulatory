import Link from "next/link";
import { PageHeader } from "@/components/page-chrome";
import { NewClientForm } from "@/components/admin/new-client-form";
import { requireStaff } from "@/lib/admin/staff";

export default async function NewClientPage() {
  await requireStaff();
  return (
    <div className="flex flex-col gap-10">
      <Link href="/admin" className="font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink">
        ← All clients
      </Link>
      <PageHeader
        eyebrow="Staff console"
        title="Add a client"
        lede="Creates the client's private workspace and emails their first user an invite. Their data is never visible to other clients."
      />
      <div className="max-w-2xl">
        <NewClientForm />
      </div>
    </div>
  );
}
