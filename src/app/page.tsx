import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ExternalLink,
  FolderKanban,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import PortfolioView from "@/components/portfolio-view";
import { FadeIn, SectionHeading } from "@/components/sections/shared";
import { INSA_EXPERIENCE } from "@/data/masterPortfolio";
import { getDomainCards, getMasterView } from "@/data/site";

const insa = INSA_EXPERIENCE;
const pillarCards = getDomainCards();

function PillarGrid() {
  return (
    <section id="domains" aria-labelledby="domains-heading" className="border-b border-line">
      <div className="mx-auto max-w-5xl px-6 py-24">
        <FadeIn>
          <SectionHeading
            eyebrow="Seven Pillars"
            title="Specialized "
            highlight="Portfolios"
            description="Six core engineering spokes plus Digital Operations, AI Data & QA. Each pillar is a complete, standalone portfolio for clients who only need that practice; the master record above stays complete."
          />

          <div className="mt-10 flex flex-wrap justify-center gap-5">
            {pillarCards.map((domain, index) => (
              <FadeIn
                key={domain.slug}
                delay={index * 0.06}
                className="h-full w-full sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)]"
              >
                <Link
                  href={`/pillars/${domain.slug}`}
                  data-pillar-slug={domain.slug}
                  id={`pillar-${domain.slug}`}
                  className="card group flex h-full scroll-mt-24 flex-col p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-emerald-400">
                      {String(index + 1).padStart(2, "0")} / {domain.label}
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-zinc-500 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-300"
                      aria-hidden="true"
                    />
                  </div>

                  <h3 className="mt-4 text-lg font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-emerald-200">
                    {domain.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-emerald-300/80">
                    {domain.tagline}
                  </p>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-400">
                    {domain.description}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1.5">
                      <FolderKanban className="h-3.5 w-3.5 text-zinc-600" aria-hidden="true" />
                      {domain.projectCount}{" "}
                      {domain.projectCount === 1 ? "project" : "projects"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-zinc-600" aria-hidden="true" />
                      {domain.credentialCount} credentials
                    </span>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    Open {domain.label} portfolio
                    <ArrowUpRight
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </FadeIn>
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <PortfolioView
      view={getMasterView()}
      pillarGrid={<PillarGrid />}
      spotlight={
        <section
          id="insa-spotlight"
          aria-labelledby="insa-spotlight-heading"
          className="border-b border-line"
        >
          <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            <div
              className="card relative overflow-hidden p-6 sm:p-8"
              style={{
                background:
                  "radial-gradient(circle at 92% 8%, rgba(197,168,128,0.24), transparent 44%), radial-gradient(circle at 6% 96%, rgba(180,110,70,0.14), transparent 40%), linear-gradient(135deg, #181512 0%, #1e1712 58%, #241b13 100%)",
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl"
              />
              <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-400/15 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-200 shadow-[0_8px_24px_-14px_rgba(197,168,128,0.7)]">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    INSA Cyber Talent Graduate (2026)
                  </span>
                  <h2
                    id="insa-spotlight-heading"
                    className="mt-4 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl"
                  >
                    {insa.title}
                  </h2>
                  <p className="mt-2 text-sm font-medium text-emerald-300">
                    {insa.stream} &middot; {insa.date}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                    {insa.summary}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-medium text-zinc-300">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-soft px-3 py-1.5">
                      <Users className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      {insa.cohort.applicants} applicants
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-soft px-3 py-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      {insa.cohort.graduates} graduates
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-soft px-3 py-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      {insa.round} &middot; Minister-attended ceremony
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-3 sm:min-w-[230px]">
                  <Link
                    href="/experience/insa"
                    className="group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-300 to-emerald-400 px-5 text-sm font-semibold text-[#161311] shadow-[0_10px_30px_-10px_rgba(197,168,128,0.7)] transition-transform duration-300 hover:-translate-y-0.5"
                  >
                    Explore INSA experience
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                  <a
                    href={insa.certificateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-soft px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-emerald-400/50 hover:text-emerald-200"
                  >
                    {insa.certificateLabel}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      }
    />
  );
}
