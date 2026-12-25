import type { Metadata } from "next";
import ResumeView from "@/components/resume-view";
import { getDomainResumeMetadata, getDomainView } from "@/data/site";

export const metadata: Metadata = getDomainResumeMetadata("digital-ops");

export default function DigitalOpsResumePage() {
  return <ResumeView view={getDomainView("digital-ops")} />;
}
