import Link from "next/link";
import { Brand } from "@/components/brand";
import { env } from "@/lib/env";
import { stubLoginAction } from "./actions";
import { isSignedInWithoutAccess } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/admin/staff";

export default async function LoginPage() {
  const isStub = env.AUTH_MODE === "stub";
  let signInUrl = "";
  let noAccess = false;
  if (!isStub) {
    const { getSignInUrl } = await import("@workos-inc/authkit-nextjs");
    signInUrl = await getSignInUrl();
    noAccess = await isSignedInWithoutAccess();
    if (noAccess && (await getStaff())) redirect("/admin");
  }
  return (
    <main className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between px-10 py-6 md:px-20">
        <Link href="/">
          <Brand size="md" />
        </Link>
        <Link
          href="/"
          className="font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink"
        >
          ← Back
        </Link>
      </header>

      <div className="grid min-h-[calc(100vh-88px)] md:grid-cols-[1fr_1.1fr]">
        {/* Editorial side */}
        <section className="hidden flex-col justify-between border-r border-ink/10 bg-paper-soft px-12 py-16 md:flex md:px-20">
          <div>
            <p className="eyebrow">Sign in</p>
            <h1 className="mt-5 max-w-sm font-light text-5xl leading-[1.04] tracking-[-0.03em]">
              Plan your quota in an <em className="text-ink-60">afternoon.</em>
            </h1>
            <p className="mt-6 max-w-sm text-base leading-relaxed text-ink-60">
              Abide reconciles your well inventory against the AER&rsquo;s public records,
              models closure liability under Directive 011, and answers regulatory
              questions with the source cited.
            </p>
          </div>

          <div className="font-mono text-[11px] leading-relaxed tracking-[0.02em] text-ink-45">
            <div>
              Contact ·{" "}
              <a
                href="mailto:hello@abideregulatory.com"
                className="text-ink hover:underline"
              >
                hello@abideregulatory.com
              </a>
            </div>
          </div>
        </section>

        {/* Form */}
        <section className="flex items-center justify-center px-6 py-16 md:px-20">
          <div className="w-full max-w-md">
            <p className="eyebrow">Enter the portal</p>
            <h2 className="mt-4 font-light text-3xl tracking-[-0.03em]">
              {isStub ? "Choose your demo tenant" : "Sign in to your account"}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-60">
              {isStub
                ? "Development mode. Pick any email + tenant slug — each slug is an isolated tenant with its own well file."
                : "Use the email and password Abide set up for your company. You'll only see your own company's wells."}
            </p>

            {isStub ? (
              <form action={stubLoginAction} className="mt-10 space-y-5">
                <label className="block">
                  <span className="eyebrow">Email</span>
                  <input
                    name="email"
                    type="email"
                    required
                    defaultValue="hello@abideregulatory.com"
                    className="mt-2 w-full rounded-md border border-ink/20 bg-paper-soft px-4 py-3 text-sm font-mono text-ink focus:border-ink/60 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="eyebrow">Tenant slug</span>
                  <input
                    name="tenantSlug"
                    required
                    defaultValue="demo-operator"
                    className="mt-2 w-full rounded-md border border-ink/20 bg-paper-soft px-4 py-3 text-sm font-mono text-ink focus:border-ink/60 focus:outline-none"
                  />
                  <span className="mt-2 block font-mono text-[11px] tracking-[0.02em] text-ink-45">
                    e.g. perpetual-energy, journey-energy, acme-resources
                  </span>
                </label>
                <label className="block">
                  <span className="eyebrow">Role</span>
                  <select
                    name="role"
                    defaultValue="OWNER"
                    className="mt-2 w-full rounded-md border border-ink/20 bg-paper-soft px-4 py-3 text-sm text-ink focus:border-ink/60 focus:outline-none"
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
                  className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-full bg-ink text-sm text-paper hover:bg-ink/90"
                >
                  Enter portal →
                </button>
                <p className="pt-2 font-mono text-[11px] tracking-[0.02em] text-ink-45">
                  Development stub · set AUTH_MODE=workos for real auth
                </p>
              </form>
            ) : (
              <div className="mt-10 space-y-4">
                {noAccess ? (
                  <p
                    role="alert"
                    className="rounded-md border border-ink/20 bg-paper-soft px-4 py-3 text-sm leading-relaxed text-ink"
                  >
                    This account isn&rsquo;t linked to a company yet. Contact{" "}
                    <a href="mailto:hello@abideregulatory.com" className="underline">
                      hello@abideregulatory.com
                    </a>{" "}
                    to get access.
                  </p>
                ) : null}
                <a
                  href={signInUrl}
                  className="inline-flex h-12 w-full items-center justify-center rounded-full bg-ink text-sm text-paper hover:bg-ink/90"
                >
                  Sign in →
                </a>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
