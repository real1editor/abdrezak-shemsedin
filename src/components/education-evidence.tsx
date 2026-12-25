"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  Search,
  X,
} from "lucide-react";
import type {
  EducationEvidenceKind,
  EducationEvidenceSlot,
  EducationGradeSlot,
  EducationHistoryStage,
  EducationSemester,
  EducationStageId,
} from "@/data/masterPortfolio";

type StageFilter = "all" | EducationStageId;

const STAGE_LABELS: Record<EducationStageId, string> = {
  university: "University",
  preparatory: "Preparatory (11–12)",
  "high-school": "High School (9–10)",
  primary: "Primary (1–8)",
  kg: "KG",
};

const KIND_ICONS: Record<EducationEvidenceKind, typeof FileText> = {
  document: FileText,
  certificate: BadgeCheck,
  transcript: FileText,
  photo: ImageIcon,
  record: FolderOpen,
};

function evidenceText(slot: EducationEvidenceSlot): string {
  return `${slot.label} ${slot.description} ${slot.fileName}`.toLowerCase();
}

function semesterText(semester: EducationSemester): string {
  return `${semester.label} ${semester.focus} ${semester.courses.join(" ")}`.toLowerCase();
}

function gradeText(grade: EducationGradeSlot): string {
  return `${grade.label} ${grade.focus} ${grade.evidence
    .map(evidenceText)
    .join(" ")}`.toLowerCase();
}

function stageSearchText(stage: EducationHistoryStage): string {
  return [
    stage.title,
    stage.subtitle,
    stage.period,
    stage.summary,
    ...stage.highlights,
    ...(stage.universityLife ?? []),
    stage.internship
      ? `${stage.internship.title} ${stage.internship.organization} ${stage.internship.period} ${stage.internship.description}`
      : "",
    ...(stage.semesters ?? []).map(semesterText),
    ...(stage.grades ?? []).map(gradeText),
    ...stage.evidence.map(evidenceText),
  ]
    .join(" ")
    .toLowerCase();
}

function countEvidence(stage: EducationHistoryStage): number {
  return (
    stage.evidence.length +
    (stage.grades?.reduce((total, grade) => total + grade.evidence.length, 0) ?? 0)
  );
}

function countPendingEvidence(stage: EducationHistoryStage): number {
  const stageLevel = stage.evidence.filter((slot) => slot.status === "pending").length;
  const gradeLevel =
    stage.grades?.reduce(
      (total, grade) =>
        total + grade.evidence.filter((slot) => slot.status === "pending").length,
      0,
    ) ?? 0;
  return stageLevel + gradeLevel;
}

function EvidenceSlotCard({
  slot,
  folder,
}: {
  slot: EducationEvidenceSlot;
  folder: string;
}) {
  const [loadFailed, setLoadFailed] = useState(false);
  const Icon = KIND_ICONS[slot.kind];
  const hasAvailableFile =
    slot.status === "available" && Boolean(slot.file) && !loadFailed;
  const expectedPath = `${folder}/${slot.fileName}`;

  return (
    <article className="rounded-xl border border-line bg-soft p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold leading-snug text-zinc-100">
              {slot.label}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              {slot.description}
            </p>
          </div>
        </div>

        {hasAvailableFile ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
            <BadgeCheck className="h-3 w-3" aria-hidden="true" />
            Local evidence
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
            <FolderOpen className="h-3 w-3" aria-hidden="true" />
            Pending local file
          </span>
        )}
      </div>

      {hasAvailableFile && slot.file ? (
        slot.kind === "photo" ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-black/20">
            <Image
              src={slot.file}
              alt={slot.label}
              width={720}
              height={480}
              unoptimized
              className="h-auto w-full object-cover"
              onError={() => setLoadFailed(true)}
            />
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-black/20 px-3 py-2.5">
            <span className="font-mono text-[10px] text-zinc-500">
              {slot.file}
            </span>
            <a
              href={slot.file}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 transition-colors hover:text-emerald-200"
            >
              Open local evidence
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        )
      ) : (
        <p className="mt-3 break-all rounded-lg border border-dashed border-line bg-black/20 px-3 py-2 font-mono text-[10px] text-zinc-500">
          Expected local file: public{expectedPath}
        </p>
      )}
    </article>
  );
}

export default function EducationEvidence({
  history,
  initialStage,
}: {
  history: EducationHistoryStage[];
  initialStage: StageFilter;
}) {
  const [stage, setStage] = useState<StageFilter>(initialStage);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<EducationStageId>>(
    () => new Set<EducationStageId>(["university"]),
  );

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => a.order - b.order),
    [history],
  );

  const totals = useMemo(
    () => ({
      stages: sortedHistory.length,
      semesters:
        sortedHistory.find((item) => item.id === "university")?.semesters?.length ?? 0,
      evidence: sortedHistory.reduce((total, item) => total + countEvidence(item), 0),
      pending: sortedHistory.reduce(
        (total, item) => total + countPendingEvidence(item),
        0,
      ),
    }),
    [sortedHistory],
  );

  const normalizedQuery = query.trim().toLowerCase();

  const visibleStages = useMemo(() => {
    return sortedHistory.filter((item) => {
      if (stage !== "all" && item.id !== stage) return false;
      if (!normalizedQuery) return true;
      return stageSearchText(item).includes(normalizedQuery);
    });
  }, [normalizedQuery, sortedHistory, stage]);

  function selectStage(next: StageFilter) {
    setStage(next);
    if (next !== "all") {
      setExpanded((previous) => new Set(previous).add(next));
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "all") {
        url.searchParams.delete("stage");
      } else {
        url.searchParams.set("stage", next);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  function toggleStage(id: EducationStageId) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const tabs: { id: StageFilter; label: string }[] = [
    { id: "all", label: "All stages" },
    ...sortedHistory.map((item) => ({
      id: item.id as StageFilter,
      label: STAGE_LABELS[item.id],
    })),
  ];

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-emerald-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to portfolio
      </Link>

      <header className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-400">
          Education Evidence
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
          Academic Record &amp; Evidence
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          The full education record, ordered top-to-bottom from Wolaita Sodo
          University through preparatory, high school, primary, and KG. Scans
          live under <code className="text-zinc-300">public/education/&lt;stage&gt;/</code>{" "}
          and unuploaded slots show a clear pending badge instead of a broken image.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-soft p-4">
            <p className="text-2xl font-bold text-zinc-100">{totals.stages}</p>
            <p className="mt-1 text-xs text-zinc-500">Education stages</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft p-4">
            <p className="text-2xl font-bold text-zinc-100">{totals.semesters}</p>
            <p className="mt-1 text-xs text-zinc-500">University semesters</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft p-4">
            <p className="text-2xl font-bold text-zinc-100">{totals.evidence}</p>
            <p className="mt-1 text-xs text-zinc-500">Evidence slots</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft p-4">
            <p className="text-2xl font-bold text-amber-200">{totals.pending}</p>
            <p className="mt-1 text-xs text-zinc-500">Pending local files</p>
          </div>
        </div>
      </header>

      <section aria-label="Education filters" className="mt-10">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Filter education by stage"
        >
          {tabs.map((tab) => {
            const active = stage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectStage(tab.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                  active
                    ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200 shadow-[0_8px_20px_-10px_rgba(197,168,128,0.6)]"
                    : "border-line bg-soft text-zinc-400 hover:border-emerald-400/30 hover:text-zinc-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search education evidence</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search stages, courses, grades, or evidence..."
              className="h-11 w-full rounded-full border border-line bg-soft pr-11 pl-11 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/50 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setExpanded(new Set(visibleStages.map((item) => item.id)))
              }
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-soft px-4 text-xs font-medium text-zinc-300 transition-colors hover:border-emerald-400/40 hover:text-emerald-200"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              Expand all
            </button>
            <button
              type="button"
              onClick={() => setExpanded(new Set())}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-soft px-4 text-xs font-medium text-zinc-300 transition-colors hover:border-emerald-400/40 hover:text-emerald-200"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              Collapse all
            </button>
          </div>
        </div>

        <p className="mt-3 text-xs text-zinc-500" aria-live="polite">
          Showing {visibleStages.length} of {sortedHistory.length} stages
          {normalizedQuery ? ` for “${query.trim()}”` : ""}.
        </p>
      </section>

      <div className="mt-6 space-y-5">
        {visibleStages.length === 0 ? (
          <div className="card p-8 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No education stages match the current filter.
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Try another keyword or clear the stage filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                selectStage("all");
              }}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20"
            >
              Reset filters
            </button>
          </div>
        ) : (
          visibleStages.map((item, index) => {
            const isExpanded = expanded.has(item.id);
            const matchingSemesters =
              item.semesters?.filter((semester) =>
                normalizedQuery
                  ? semesterText(semester).includes(normalizedQuery)
                  : true,
              ) ?? [];
            const semestersToShow =
              matchingSemesters.length > 0 ? matchingSemesters : item.semesters ?? [];

            const matchingGrades =
              item.grades?.filter((grade) =>
                normalizedQuery ? gradeText(grade).includes(normalizedQuery) : true,
              ) ?? [];
            const gradesToShow =
              matchingGrades.length > 0 ? matchingGrades : item.grades ?? [];

            const matchingEvidence = item.evidence.filter((slot) =>
              normalizedQuery ? evidenceText(slot).includes(normalizedQuery) : true,
            );
            const evidenceToShow =
              matchingEvidence.length > 0 ? matchingEvidence : item.evidence;

            const years = Array.from(new Set(semestersToShow.map((s) => s.year)));

            return (
              <article
                key={item.id}
                id={`stage-${item.id}`}
                className="card overflow-hidden"
              >
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-400">
                        Stage {String(index + 1).padStart(2, "0")} / {item.title}
                      </p>
                      <h2 className="mt-2 text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-sm font-medium text-emerald-300/80">
                        {item.subtitle}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">{item.period}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                          item.status === "current"
                            ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                            : "border-line bg-soft text-zinc-500"
                        }`}
                      >
                        {item.status === "current" ? "Current" : "Completed"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleStage(item.id)}
                        aria-expanded={isExpanded}
                        aria-controls={`stage-panel-${item.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-soft px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-emerald-400/40 hover:text-emerald-200"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isExpanded ? "Collapse" : "Expand"}
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 max-w-4xl text-sm leading-relaxed text-zinc-400">
                    {item.summary}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {item.highlights.map((highlight) => (
                      <span
                        key={highlight}
                        className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300"
                      >
                        {highlight}
                      </span>
                    ))}
                  </div>
                </div>

                {isExpanded && (
                  <div
                    id={`stage-panel-${item.id}`}
                    className="space-y-8 border-t border-line bg-black/10 p-5 sm:p-6"
                  >
                    {item.semesters && semestersToShow.length > 0 && (
                      <section>
                        <div className="flex items-center gap-2">
                          <GraduationCap
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
                            {item.semesters.length}-semester course structure
                          </h3>
                        </div>
                        <p className="mt-2 text-xs text-zinc-500">
                          Grouped by academic year. Each semester lists the core
                          course focus for the Computer Stream track.
                        </p>

                        <div className="mt-5 space-y-6">
                          {years.map((year) => (
                            <div key={year}>
                              <h4 className="text-sm font-semibold text-zinc-200">
                                Year {year}
                              </h4>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                {semestersToShow
                                  .filter((semester) => semester.year === year)
                                  .map((semester) => (
                                    <article
                                      key={semester.id}
                                      className="rounded-xl border border-line bg-soft p-4"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-400">
                                          {semester.label}
                                        </span>
                                        <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-zinc-500">
                                          Semester {semester.semester} / 11
                                        </span>
                                      </div>
                                      <p className="mt-2 text-sm font-semibold text-zinc-100">
                                        {semester.focus}
                                      </p>
                                      <div className="mt-3 flex flex-wrap gap-1.5">
                                        {semester.courses.map((course) => (
                                          <span
                                            key={course}
                                            className="rounded-full border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300"
                                          >
                                            {course}
                                          </span>
                                        ))}
                                      </div>
                                    </article>
                                  ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {item.universityLife && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
                          University life
                        </h3>
                        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                          {item.universityLife.map((entry) => (
                            <li
                              key={entry}
                              className="flex items-start gap-2.5 rounded-xl border border-line bg-soft p-4 text-xs leading-relaxed text-zinc-400"
                            >
                              <span
                                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                                aria-hidden="true"
                              />
                              <span>{entry}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {item.internship && (
                      <section>
                        <div className="flex items-center gap-2">
                          <Briefcase
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
                            Internship
                          </h3>
                        </div>
                        <div className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h4 className="text-sm font-semibold text-zinc-100">
                              {item.internship.title}
                            </h4>
                            <span className="text-xs text-zinc-500">
                              {item.internship.period}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-emerald-300/80">
                            {item.internship.organization}
                          </p>
                          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                            {item.internship.description}
                          </p>
                        </div>
                      </section>
                    )}

                    {item.grades && gradesToShow.length > 0 && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
                          Grades &amp; evidence slots
                        </h3>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {gradesToShow.map((grade) => (
                            <article
                              key={grade.id}
                              className="rounded-xl border border-line bg-soft p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-sm font-semibold text-zinc-100">
                                  {grade.label}
                                </h4>
                                <span className="text-[10px] text-zinc-500">
                                  {grade.evidence.length}{" "}
                                  {grade.evidence.length === 1 ? "slot" : "slots"}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                                {grade.focus}
                              </p>
                              <div className="mt-3 space-y-3">
                                {grade.evidence.map((slot) => (
                                  <EvidenceSlotCard
                                    key={slot.id}
                                    slot={slot}
                                    folder={item.folder}
                                  />
                                ))}
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}

                    {evidenceToShow.length > 0 && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
                          Stage evidence slots
                        </h3>
                        <p className="mt-2 text-xs text-zinc-500">
                          Folder:{" "}
                          <code className="text-zinc-400">
                            public{item.folder}/
                          </code>
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {evidenceToShow.map((slot) => (
                            <EvidenceSlotCard
                              key={slot.id}
                              slot={slot}
                              folder={item.folder}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </main>
  );
}
