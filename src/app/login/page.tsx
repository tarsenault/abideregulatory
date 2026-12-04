import { Brand } from "@/components/brand";
import { env } from "@/lib/env";
import { stubLoginAction } from "./actions";

export default function LoginPage() {
  const isStub = env.AUTH_MODE === "stub";
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="w-full max-w-md">
        <Brand size="lg" />
        <h1 className="mt-10 font-serif text-3xl tracking-tighter2">Sign in to Abide</h1>
        <p className="mt-3 text-sm text-ink-60">
          {isStub
            ? "Dev stub mode. Pick a demo role to continue."
            : "You'll be redirected to WorkOS to authenticate."}
        </p>

        {isStub ? (
          <form action={stubLoginAction} className="mt-8 space-y-4">
            <label className="block">
              <span className="eyebrow">Email</span>
              <input
                name="email"
                type="email"
                required
                defaultValue="demo@abide.test"
                className="mt-2 w-full rounded border border-ink/20 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="eyebrow">Tenant slug</span>
              <input
                name="tenantSlug"
                required
                defaultValue="demo"
                className="mt-2 w-full rounded border border-ink/20 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="eyebrow">Role</span>
              <select
                name="role"
                defaultValue="OWNER"
                className="mt-2 w-full rounded border border-ink/20 bg-white px-3 py-2 text-sm"
              >
                <option value="OWNER">Owner</option>
                <option value="OPERATOR">Operator</option>
                <option value="COMPLIANCE">Compliance</option>
                <option value="CONSULTANT_READONLY">Consultant (read-only)</option>
                <option value="VIEWER">Viewer</option>
              </select>
            </label>
            <button
              type="submit"
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-ink text-paper"
            >
              Enter portal
            </button>
            <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
              Dev stub · set AUTH_MODE=workos to use real auth
            </p>
          </form>
        ) : (
          <a
            href="/api/auth/workos"
            className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-full bg-ink text-paper"
          >
            Continue with WorkOS
          </a>
        )}
      </div>
    </main>
  );
}
