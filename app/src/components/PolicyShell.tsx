import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { Footer } from "./Footer";

export function PolicyShell({
  locale,
  eyebrow,
  title,
  intro,
  children,
}: {
  locale: "en" | "bn";
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader locale={locale} active="none" />
      <main className="min-h-screen bg-bg text-ink pb-16">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <header className="haat-glass rounded-2xl border p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {eyebrow}
            </p>
            <h1 className="mt-2 font-display text-3xl font-medium leading-tight text-ink sm:text-4xl">
              {title}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{intro}</p>
          </header>
          <div className="mt-6 space-y-5">{children}</div>
        </div>
      </main>
      <Footer locale={locale} />
    </>
  );
}

export function PolicySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="haat-glass rounded-2xl border p-6 sm:p-7">
      <h2 className="font-display text-xl font-medium text-ink">{title}</h2>
      <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-muted">
        {children}
      </div>
    </section>
  );
}
