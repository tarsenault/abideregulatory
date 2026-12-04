import Link from "next/link";
import { Brand } from "@/components/brand";

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between px-10 py-6 md:px-20">
        <Brand size="md" />
        <nav className="hidden items-center gap-8 text-sm text-ink-60 md:flex">
          <a href="#product">Product</a>
          <a href="#data">Data</a>
          <a href="#regs">Regulations</a>
          <Link href="/login">Pricing</Link>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/login" className="text-ink-60">
            Sign in
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-paper"
          >
            Book a demo
          </Link>
        </div>
      </header>

      <section className="px-10 pb-24 pt-20 md:px-20">
        <p className="eyebrow">Built for Alberta upstream operators · 100–2,000 wells</p>
        <h1 className="mt-6 max-w-4xl font-serif text-5xl leading-[1.05] tracking-tighter2 md:text-7xl">
          Plan your Directive 088 licensee quota in an{" "}
          <em className="font-light italic">afternoon.</em>
        </h1>
        <p className="mt-8 max-w-xl text-lg text-ink-60">
          Abide reconciles your well inventory against the AER&rsquo;s public records, models
          closure liability under Directive 011, and answers regulatory questions with the
          source cited.
        </p>
        <div className="mt-10 flex gap-3">
          <Link
            href="/login"
            className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm text-paper"
          >
            Book a 30-minute demo
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-12 items-center rounded-full border border-ink/25 px-6 text-sm text-ink"
          >
            See the dashboard
          </Link>
        </div>
      </section>

      <section className="border-t border-ink/10 bg-paper-soft px-10 py-20 md:px-20">
        <p className="eyebrow">(01) Abide</p>
        <p className="mt-10 max-w-4xl font-serif text-3xl leading-snug tracking-tightish md:text-4xl">
          Successful closure planning in Alberta&rsquo;s new liability regime.{" "}
          <span className="text-ink-60">
            One place to reconcile wells, plan spend against your quota, and get answers you
            can cite to the board.
          </span>
        </p>
      </section>

      <footer className="border-t border-ink/10 bg-paper-soft px-10 py-10 md:px-20">
        <div className="flex flex-wrap items-end justify-between gap-6 text-xs text-ink-45">
          <div>
            <Brand size="sm" />
            <div className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em]">
              Contact ·{" "}
              <a
                href="mailto:hello@abideregulatory.com"
                className="text-ink hover:underline"
              >
                hello@abideregulatory.com
              </a>
            </div>
          </div>
          <div className="text-right font-mono uppercase tracking-[0.1em]">
            <div>Abide is a product of Hopatoo Innovation.</div>
            <div>© 2026 · All AER directive references © Alberta Energy Regulator · Fair dealing</div>
          </div>
        </div>
      </footer>
    </main>
  );
}
