import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  Presentation,
  ShieldCheck,
  Users,
} from "lucide-react";
import SeoLayout from "@/components/seo-layout";
import { INSA_EXPERIENCE } from "@/data/masterPortfolio";
import { siteUrl } from "@/data/site";

const insa = INSA_EXPERIENCE;
const title = "INSA Cyber Talent Experience";
const description = `${insa.standing} (${insa.date}) — ${insa.stream}. ${insa.cohort.context}`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/experience/insa" },
  openGraph: {
    title,
    description,
    url: `${siteUrl}/experience/insa`,
    siteName: "Abdrezak Shemsedin",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function InsaExperiencePage() {
  return (
    <SeoLayout>
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to portfolio
        </Link>

        <header className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-400">
            INSA Cyber Talent &middot; {insa.round}
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
            {insa.title}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {insa.issuer} &middot; {insa.date}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-400/15 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-emerald-200">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {insa.standing}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-soft px-3.5 py-1.5 text-[11px] font-medium text-zinc-300">
              {insa.stream}
            </span>
          </div>

          <p className="mt-5 max-w-3xl text-base leading-relaxed text-zinc-300">
            {insa.summary}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={insa.certificateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-emerald-300 to-emerald-400 px-5 text-sm font-semibold text-[#161311] transition-transform hover:-translate-y-0.5"
            >
              {insa.certificateLabel}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/#insa-spotlight"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-soft px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-emerald-400/50 hover:text-emerald-200"
            >
              Back to hub spotlight
            </Link>
          </div>
        </header>

        <section aria-labelledby="cohort-heading" className="mt-14">
          <h2
            id="cohort-heading"
            className="text-xl font-bold tracking-tight text-zinc-100"
          >
            Cohort at a glance
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-line bg-soft p-5">
              <Users className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-2xl font-bold text-zinc-100">
                {insa.cohort.applicants}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Applicants</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft p-5">
              <GraduationCap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-2xl font-bold text-zinc-100">
                {insa.cohort.graduates}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Graduates</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft p-5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-lg font-bold text-zinc-100">{insa.round}</p>
              <p className="mt-1 text-xs text-zinc-500">Cohort</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft p-5">
              <BadgeCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-lg font-bold text-zinc-100">{insa.date}</p>
              <p className="mt-1 text-xs text-zinc-500">Completed</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-5 text-sm leading-relaxed text-zinc-300">
            <p>{insa.cohort.context}</p>
            <p className="mt-2 text-zinc-400">{insa.ceremonyNote}</p>
          </div>
        </section>

        <section aria-labelledby="exercises-heading" className="mt-14">
          <div className="flex items-start gap-3">
            <FlaskConical className="mt-1 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <h2
                id="exercises-heading"
                className="text-xl font-bold tracking-tight text-zinc-100"
              >
                Labs &amp; hands-on exercises
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
                The {insa.stream} stream paired short theory briefings with practical,
                hands-on exercises across secure development, networking, systems,
                cryptography, and incident triage.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {insa.exercises.map((exercise, index) => (
              <article
                key={exercise.title}
                className="rounded-2xl border border-line bg-soft p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-400">
                    Lab {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-[10px] font-medium text-zinc-400">
                    {exercise.format}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-zinc-100">
                  {exercise.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {exercise.focus}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {exercise.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="seminar-heading" className="mt-14">
          <div className="flex items-start gap-3">
            <Presentation className="mt-1 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <h2
                id="seminar-heading"
                className="text-xl font-bold tracking-tight text-zinc-100"
              >
                Seminar &amp; talk summary
              </h2>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-line bg-zinc-900/40 p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
              Seminar talk
            </p>
            <h3 className="mt-3 text-xl font-bold leading-snug text-zinc-100">
              &ldquo;{insa.seminar.title}&rdquo;
            </h3>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">
              {insa.seminar.summary}
            </p>
            <ul className="mt-5 space-y-3">
              {insa.seminar.takeaways.map((takeaway) => (
                <li
                  key={takeaway}
                  className="flex items-start gap-3 text-sm leading-relaxed text-zinc-400"
                >
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="certificate-heading"
          className="mt-14 rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-6 sm:p-8"
        >
          <h2
            id="certificate-heading"
            className="text-xl font-bold tracking-tight text-zinc-100"
          >
            Certificate
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
            The INSA Cyber Talent 5th-Round program record is available as a PDF
            certificate. It documents completion of the Development &amp; Emerging
            Technologies stream in {insa.date}.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href={insa.certificateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-emerald-300 to-emerald-400 px-5 text-sm font-semibold text-[#161311] transition-transform hover:-translate-y-0.5"
            >
              {insa.certificateLabel}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-soft px-5 text-sm font-medium text-zinc-200 transition-colors hover:border-emerald-400/50 hover:text-emerald-200"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to portfolio
            </Link>
          </div>
        </section>
      </main>
    </SeoLayout>
  );
}
