import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PortfolioView from "@/components/portfolio-view";
import { pillarOrder } from "@/data/masterPortfolio";
import { getDomainMetadata, getDomainView, isDomainSlug } from "@/data/site";

type PillarPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return pillarOrder.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PillarPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isDomainSlug(slug)) return {};
  const meta = getDomainMetadata(slug);
  return {
    ...meta,
    alternates: { canonical: `/pillars/${slug}` },
  };
}

export default async function PillarPage({ params }: PillarPageProps) {
  const { slug } = await params;
  if (!isDomainSlug(slug)) notFound();
  return <PortfolioView view={getDomainView(slug)} />;
}
