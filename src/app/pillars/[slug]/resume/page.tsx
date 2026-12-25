import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ResumeView from "@/components/resume-view";
import { pillarOrder } from "@/data/masterPortfolio";
import { getDomainResumeMetadata, getDomainView, isDomainSlug } from "@/data/site";

type PillarResumePageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return pillarOrder.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PillarResumePageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isDomainSlug(slug)) return {};
  const meta = getDomainResumeMetadata(slug);
  return {
    ...meta,
    alternates: { canonical: `/pillars/${slug}/resume` },
  };
}

export default async function PillarResumePage({
  params,
}: PillarResumePageProps) {
  const { slug } = await params;
  if (!isDomainSlug(slug)) notFound();
  return <ResumeView view={getDomainView(slug)} />;
}
