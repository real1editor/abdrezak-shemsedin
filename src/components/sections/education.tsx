"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { EDUCATION_HISTORY } from "@/data/masterPortfolio";
import { FadeIn, SectionHeading } from "./shared";

export default function Education() {
  const stages = [...EDUCATION_HISTORY].sort((a, b) => a.order - b.order);

  return (
    <section id="education" aria-labelledby="edu-heading" className="border-b border-line">
      <div className="mx-auto max-w-5xl px-6 py-24">
        <FadeIn>
          <SectionHeading
            eyebrow="Education"
            title="Edu"
            highlight="cation"
            description="The compact timeline; open any stage on the dedicated Education Evidence page for semester grouping, grades, and local scan slots."
          />
          <div className="relative mt-10 ml-4 border-l border-emerald-400/25 pl-8">
            {stages.map((item) => (
              <article key={item.id} className="relative pb-8 last:pb-0">
                <div
                  className={`absolute -left-[37px] top-1.5 h-3 w-3 rounded-full border ${
                    item.status === "current"
                      ? "border-emerald-400 bg-emerald-400"
                      : "border-line bg-zinc-900"
                  }`}
                />
                {item.status === "current" && (
                  <div className="absolute -left-[41px] top-0 h-5 w-5 animate-[pulseDot_2.2s_ease-in-out_infinite] rounded-full bg-emerald-400/25" />
                )}

                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold leading-snug text-zinc-100">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-emerald-300/80">
                      {item.subtitle}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      item.status === "current"
                        ? "border border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                        : "border border-line bg-soft text-zinc-500"
                    }`}
                  >
                    {item.status === "current" ? "Current" : "Completed"}
                  </span>
                </div>

                <p className="mt-1 text-xs text-zinc-500">{item.period}</p>
                <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-500">
                  {item.summary}
                </p>

                <Link
                  href={`/education?stage=${item.id}`}
                  className="group mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:text-emerald-200"
                >
                  View {item.title} evidence
                  <ArrowUpRight
                    className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </article>
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
