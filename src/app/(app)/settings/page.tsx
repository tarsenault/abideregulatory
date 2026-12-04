import { getTenantContext } from "@/lib/tenant";
import { requireSession } from "@/lib/auth";

export default async function SettingsPage() {
  const ctx = await getTenantContext();
  const session = await requireSession();

  return (
    <div>
      <p className="eyebrow">Tenant settings</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tighter2">Settings</h1>

      <dl className="mt-10 grid gap-x-8 gap-y-5 text-sm md:grid-cols-2">
        <div>
          <dt className="eyebrow">Tenant id</dt>
          <dd className="mt-2 font-mono text-xs text-ink">{ctx.tenantId}</dd>
        </div>
        <div>
          <dt className="eyebrow">Tenant slug</dt>
          <dd className="mt-2 font-mono text-xs text-ink">{ctx.tenantSlug}</dd>
        </div>
        <div>
          <dt className="eyebrow">Signed in as</dt>
          <dd className="mt-2 text-ink">{session.email}</dd>
        </div>
        <div>
          <dt className="eyebrow">Role</dt>
          <dd className="mt-2 text-ink">{session.role}</dd>
        </div>
      </dl>
    </div>
  );
}
