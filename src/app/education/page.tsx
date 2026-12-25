import type { Metadata } from "next";
import { Suspense } from "react";
import EducationEvidence from "@/components/education-evidence";
import SeoLayout from "@/components/seo-layout";
import { EDUCATION_HISTORY } from "@/data/masterPortfolio";
import type { EducationStageId } from "@/data/masterPortfolio";
import { siteUrl } from "@/data/site";

export const metadata: Metadata = {
  title: "Education Evidence",
  description:
    "Top-to-bottom education evidence record for Abdrezak Shemsedin: Wolaita Sodo University (11-semester structure), preparatory, high school, primary, and KG with local scan slots.",
  alternates: { canonical: "/education" },
  openGraph: {
    title: "Education Evidence — Abdrezak Shemsedin",
    description:
      "Academic timeline and evidence slots from Wolaita Sodo University through preparatory, high school, primary, and KG.",
    url: `${siteUrl}/education`,
    siteName: "Abdrezak Shemsedin",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title: "Education Evidence — Abdrezak Shemsedin",
    description:
      "Academic timeline and evidence slots from Wolaita Sodo University through preparatory, high school, primary, and KG.",
  },
};

type EducationPageProps = {
  searchParams: Promise<{ stage?: string | string[] }>;
};

function normalizeStage(value: string | string[] | undefined): "all" | EducationStageId {
  const raw = Array.isArray(value) ? value[0] : value;
  return EDUCATION_HISTORY.some((stage) => stage.id === raw)
    ? (raw as EducationStageId)
    : "all";
}

export default async function EducationPage({ searchParams }: EducationPageProps) {
  const params = await searchParams;
  const initialStage = normalizeStage(params.stage);

  return (
    <SeoLayout>
      <Suspense
        fallback={
          <main className="mx-auto max-w-5xl px-6 py-12">
            <p className="text-sm text-zinc-400">Loading education evidence…</p>
          </main>
        }
      >
        <EducationEvidence history={EDUCATION_HISTORY} initialStage={initialStage} />
      </Suspense>
    </SeoLayout>
  );
}
