/**
 * Autonomous, self-updating portfolio knowledge engine.
 *
 * All live content is compiled from the website's single source of truth
 * (`src/data/masterPortfolio.ts` + `src/data/site.ts`). Whenever portfolio data
 * or code changes and the app is rebuilt/redeployed, this module produces a
 * fresh `PortfolioKnowledge` object and a deterministic SHA-256 `versionHash`.
 *
 * The identity boundaries and ecosystem registry below are the only manually
 * curated parts: they encode non-negotiable identity rules and a few named
 * portfolio entities that are not yet present in the public site data.
 */

import { createHash } from "node:crypto";
import {
  EDUCATION_HISTORY,
  INSA_EXPERIENCE,
  credentials as masterCredentials,
  pillars as masterPillars,
  profile,
  type CredentialTag,
  type PillarId,
} from "@/data/masterPortfolio";
import { masterSiteData, siteProjects, siteUrl } from "@/data/site";

export const PORTFOLIO_KNOWLEDGE_SCHEMA_VERSION = 1;

/* --------------------------------- Types ---------------------------------- */

export interface PortfolioContactLink {
  id: string;
  label: string;
  handle: string;
  href: string;
  source: "master-profile" | "site";
}

export interface PortfolioProjectLink {
  label: string;
  href: string;
}

export interface PortfolioProjectKnowledge {
  slug: string;
  title: string;
  aliases: string[];
  category: string;
  year: string | null;
  role: string | null;
  status: string;
  summary: string;
  problem: string | null;
  solution: string | null;
  architecture: string[];
  impact: string[];
  stack: string[];
  pillars: PillarId[];
  featured: boolean;
  links: PortfolioProjectLink[];
  source: "site" | "ecosystem";
}

export interface PortfolioPillarKnowledge {
  id: PillarId;
  order: number;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  focus: string;
  specializations: string[];
  aliases: string[];
  route: string;
  coreCompetencies: string[];
  subSkills: string[];
  projectSlugs: string[];
  credentialIds: string[];
  featuredCredentialIds: string[];
}

export interface PortfolioCredentialKnowledge {
  id: string;
  title: string;
  issuer: string;
  issueDate: string;
  issuedAt: string;
  pillarTags: CredentialTag[];
  featuredInPillar: boolean;
  archived: boolean;
  credentialId: string | null;
  verificationUrl: string | null;
  verificationLabel: string | null;
  skills: string[];
}

export interface PortfolioEducationHistoryItem {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  period: string;
  status: "current" | "completed";
  summary: string;
  highlights: string[];
  internship: {
    title: string;
    organization: string;
    period: string;
    description: string;
  } | null;
  semesters: {
    label: string;
    focus: string;
    courses: string[];
  }[];
}

export interface PortfolioIdentity {
  fullName: string;
  displayName: string;
  aliases: string[];
  initials: string;
  headline: string;
  shortHeadline: string;
  bio: string;
  philosophy: string;
  philosophyPrinciples: string[];
  location: string;
  availability: string;
  website: string;
  handles: {
    official: {
      handle: "@ashakimo";
      username: "ashakimo";
      url: string;
      botUsername: "@ashakimoBot";
      purpose: string;
    };
    videoAndCode: {
      handle: "real1editor";
      username: "real1editor";
      urls: {
        github: string;
        linktree: string;
        x: string;
      };
      purpose: string;
    };
  };
  education: {
    degree: string;
    stream: string;
    institution: string;
    standing: string;
    expectedGraduation: string;
    graduationYear: number;
    summary: string;
  };
  insa: {
    program: "INSA Cyber Talent Summer Camp 2026";
    year: 2026;
    status: "Graduate";
    track: "Development and Emerging Technologies";
    isCybersecurityProfessional: false;
    clarification: string;
    record: {
      id: string;
      program: string;
      title: string;
      issuer: string;
      standing: string;
      round: string;
      date: string;
      stream: string;
      summary: string;
      ceremonyNote: string;
      exercises: {
        title: string;
        format: string;
        focus: string;
        skills: string[];
      }[];
      seminar: {
        title: string;
        summary: string;
        takeaways: string[];
      };
      certificateUrl: string;
      certificateLabel: string;
      highlights: string[];
    };
  };
  boundaries: {
    officialHandle: "@ashakimo";
    officialHandleScope: "digital services & engineering";
    real1editorHandle: "real1editor";
    real1editorScope: "video editing/code repos only";
    education: string;
    insa: string;
    cybersecurityClarification: string;
    rules: string[];
  };
}

export interface PortfolioKnowledge {
  schemaVersion: number;
  hashAlgorithm: "sha256";
  versionHash: string;
  identity: PortfolioIdentity;
  pillars: PortfolioPillarKnowledge[];
  projects: PortfolioProjectKnowledge[];
  credentials: PortfolioCredentialKnowledge[];
  credentialSummary: {
    total: number;
    featured: number;
    archived: number;
    vaultOnly: number;
  };
  contact: {
    website: string;
    officialHandle: "@ashakimo";
    telegram: string;
    primaryEmail: string;
    links: PortfolioContactLink[];
  };
  education: {
    current: PortfolioIdentity["education"];
    history: PortfolioEducationHistoryItem[];
  };
  experience: {
    title: string;
    company: string;
    period: string;
    description: string;
  }[];
  services: {
    title: string;
    description: string;
  }[];
  skills: {
    primary: string[];
    ai: string[];
    data: string[];
    additional: string[];
  };
  tools: string[];
  languages: {
    name: string;
    native: string;
    level: string;
  }[];
  faq: {
    question: string;
    answer: string;
  }[];
  routes: {
    website: string;
    resume: string;
    education: string;
    insa: string;
    pillars: Record<PillarId, string>;
    seoPages: {
      title: string;
      description: string;
      href: string;
    }[];
  };
}

type PortfolioKnowledgeContent = Omit<PortfolioKnowledge, "versionHash">;

/* --------------------------- Curated boundaries --------------------------- */

const PILLAR_ENRICHMENT: Record<
  PillarId,
  { focus: string; specializations: string[]; aliases: string[]; route: string }
> = {
  ece: {
    focus: "Computer Networking & Systems Engineering · BPC Net Management",
    specializations: [
      "Computer Networking & Systems Engineering",
      "BPC Net Management",
    ],
    aliases: [
      "Electrical & Computer Engineering",
      "ECE",
      "Computer Engineering",
      "Computer Networking & Systems Engineering",
      "BPC Net Management",
      "Butajira Polytechnic Net Management",
      "Networking",
      "Systems Engineering",
    ],
    route: "/ece",
  },
  fullstack: {
    focus: "Full-Stack Development",
    specializations: ["visitwerabe", "nurotewedede", "enough"],
    aliases: [
      "Full-Stack Development",
      "Full-Stack Web & App Development",
      "Full-Stack",
      "Fullstack",
      "Web & App Development",
    ],
    route: "/fullstack",
  },
  ai: {
    focus: "AI Systems Engineering",
    specializations: ["life-command-automation", "@ashakimoBot", "Sebegne AI"],
    aliases: [
      "AI Systems Engineering",
      "AI Systems & Agent Engineering",
      "AI Systems",
      "AI Agents",
      "AI",
    ],
    route: "/ai",
  },
  "ml-dl": {
    focus: "Machine Learning & Deep Learning",
    specializations: ["Biometric Face Recognition", "Bitcoin Price Prediction"],
    aliases: [
      "Machine Learning & Deep Learning",
      "ML / DL",
      "ML/DL",
      "ML & DL",
      "Machine Learning",
      "Deep Learning",
      "Computer Vision",
    ],
    route: "/ml-dl",
  },
  data: {
    focus: "Data Analysis",
    specializations: ["Data Analysis & Visualization"],
    aliases: [
      "Data Analysis",
      "Data Analysis & Visualization",
      "Data Analytics",
      "Data",
    ],
    route: "/data",
  },
  video: {
    focus: "Creative Studio",
    specializations: ["Creative Studio & Video Production"],
    aliases: [
      "Creative Studio",
      "Creative Studio & Video Production",
      "Video Production",
      "Video Editing",
      "Video",
    ],
    route: "/video",
  },
  "digital-ops": {
    focus: "Digital Operations",
    specializations: [
      "uTest",
      "R&D/EOC data annotation",
      "Dala Studio & Gebeya ambassador",
    ],
    aliases: [
      "Digital Operations",
      "Digital Operations, AI Data & QA",
      "Digital Ops",
      "AI Data",
      "Data Annotation",
      "QA",
      "uTest",
      "Dala Studio",
      "Gebeya",
    ],
    route: "/digital-ops",
  },
};

interface EcosystemEntry {
  slug: string;
  title: string;
  pillarIds: PillarId[];
  aliases: string[];
  summary: string;
  links?: PortfolioProjectLink[];
  matchProjectSlugs?: string[];
}

/**
 * Named portfolio entities from the product brief that are not all present in
 * the current public site data. Matching entries enrich an existing live
 * project with aliases; unmatched entries are added as lightweight ecosystem
 * records without inventing unverified details or links.
 */
const ECOSYSTEM_REGISTRY: readonly EcosystemEntry[] = [
  {
    slug: "bpc-net-management",
    title: "BPC Net Management",
    pillarIds: ["ece", "fullstack"],
    aliases: [
      "BPC Net Management",
      "BPC Net",
      "Butajira Polytechnic Net Management",
      "Butajira Polytechnic network management",
    ],
    summary:
      "Campus network asset, switch, port, and cable infrastructure management system delivered for Butajira Polytechnic College.",
    matchProjectSlugs: ["butajira-polytechnic-net"],
  },
  {
    slug: "visitwerabe",
    title: "Visit Werabe",
    pillarIds: ["fullstack"],
    aliases: ["visitwerabe", "Visit Werabe", "visit werabe"],
    summary:
      "Full-stack web project in my portfolio ecosystem; a public case study is not yet published on the website.",
  },
  {
    slug: "life-command-automation",
    title: "Life Command Automation",
    pillarIds: ["ai"],
    aliases: ["life-command-automation", "Life Command Automation", "Life Command"],
    summary:
      "AI systems / automation project in my portfolio ecosystem; a full case study is not yet published on the website.",
  },
  {
    slug: "ashakimo-bot",
    title: "@ashakimoBot",
    pillarIds: ["ai", "fullstack"],
    aliases: ["@ashakimoBot", "ashakimoBot", "ashakimo bot"],
    summary:
      "My official Telegram bot and Mini App — digital services & engineering. Ask me by text or voice, search inline, or open my portfolio.",
    links: [{ label: "Open in Telegram", href: "https://t.me/ashakimoBot" }],
  },
  {
    slug: "sebegne-ai",
    title: "Sebegne AI",
    pillarIds: ["ai"],
    aliases: ["Sebegne AI", "Sebegne"],
    summary:
      "AI system project in my portfolio ecosystem; a full case study is not yet published on the website.",
  },
  {
    slug: "biometric-face-recognition",
    title: "Biometric Face Recognition",
    pillarIds: ["ml-dl", "ai", "fullstack"],
    aliases: [
      "Biometric Face Recognition",
      "Biometric Face Recognition Attendance System",
      "Biometric Attendance",
      "Face Recognition Attendance",
    ],
    summary:
      "Real-time facial recognition attendance pipeline built with Python, OpenCV, and FastAPI.",
    matchProjectSlugs: ["biometric-attendance"],
  },
  {
    slug: "bitcoin-price-prediction",
    title: "Bitcoin Price Prediction",
    pillarIds: ["ml-dl", "data"],
    aliases: [
      "Bitcoin Price Prediction",
      "Bitcoin prediction",
      "BTC price prediction",
    ],
    summary:
      "Machine learning / deep learning project for Bitcoin price prediction in my portfolio ecosystem.",
  },
];

const SITE_SOCIAL_LABELS: Record<string, string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  upwork: "Upwork",
  email: "Email (site contact)",
  telegram: "Telegram",
  phone: "Phone",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X (Twitter)",
};

/* ------------------------------- Builders --------------------------------- */

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function socialHref(id: string, fallback: string): string {
  return profile.socials.find((social) => social.id === id)?.href ?? fallback;
}

function toFirstPersonBio(bio: string, fullName: string): string {
  const prefix = `${fullName} is `;
  return bio.startsWith(prefix) ? `I'm ${bio.slice(prefix.length)}` : bio;
}

function buildIdentity(): PortfolioIdentity {
  const officialUrl = socialHref("telegram", "https://t.me/ashakimo");

  return {
    fullName: profile.fullName,
    displayName: "Abdrezak Shemsedin",
    aliases: [
      "Abdrezak Shemsedin",
      "Abdrezak Shemsedin Hakimo",
      "Abdurazak Shemsedin",
      "Abdrezak",
      "ashakimo",
    ],
    initials: profile.initials,
    headline: profile.headline,
    shortHeadline: profile.shortHeadline,
    bio: toFirstPersonBio(profile.bio, profile.fullName),
    philosophy: profile.philosophy,
    philosophyPrinciples: [...profile.philosophyPrinciples],
    location: profile.location,
    availability: profile.availability,
    website: siteUrl,
    handles: {
      official: {
        handle: "@ashakimo",
        username: "ashakimo",
        url: officialUrl,
        botUsername: "@ashakimoBot",
        purpose:
          "Official handle for digital services & engineering, including @ashakimoBot.",
      },
      videoAndCode: {
        handle: "real1editor",
        username: "real1editor",
        urls: {
          github: socialHref("github", "https://github.com/real1editor"),
          linktree: socialHref("linktree", "https://linktr.ee/real1editor"),
          x: "https://x.com/real1editor",
        },
        purpose:
          "Strictly for video editing / creative studio and code repositories only.",
      },
    },
    education: {
      degree: profile.education.degree,
      stream: profile.education.stream,
      institution: profile.education.institution,
      standing: profile.education.standing,
      expectedGraduation: profile.education.expectedGraduation,
      graduationYear: 2027,
      summary:
        "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University.",
    },
    insa: {
      program: "INSA Cyber Talent Summer Camp 2026",
      year: 2026,
      status: "Graduate",
      track: "Development and Emerging Technologies",
      isCybersecurityProfessional: false,
      clarification:
        "INSA Cyber Talent Summer Camp 2026 graduate (Development and Emerging Technologies track).",
      record: {
        id: INSA_EXPERIENCE.id,
        program: INSA_EXPERIENCE.program,
        title: INSA_EXPERIENCE.title,
        issuer: INSA_EXPERIENCE.issuer,
        standing: INSA_EXPERIENCE.standing,
        round: INSA_EXPERIENCE.round,
        date: INSA_EXPERIENCE.date,
        stream: INSA_EXPERIENCE.stream,
        summary: INSA_EXPERIENCE.summary,
        ceremonyNote: INSA_EXPERIENCE.ceremonyNote,
        exercises: INSA_EXPERIENCE.exercises.map((exercise) => ({
          title: exercise.title,
          format: exercise.format,
          focus: exercise.focus,
          skills: [...exercise.skills],
        })),
        seminar: {
          title: INSA_EXPERIENCE.seminar.title,
          summary: INSA_EXPERIENCE.seminar.summary,
          takeaways: [...INSA_EXPERIENCE.seminar.takeaways],
        },
        certificateUrl: INSA_EXPERIENCE.certificateUrl,
        certificateLabel: INSA_EXPERIENCE.certificateLabel,
        // Omit unverified cohort metrics from the AI knowledge context.
        highlights: INSA_EXPERIENCE.highlights.filter(
          (highlight) => !/\b(?:applicants|graduates)\b/i.test(highlight),
        ),
      },
    },
    boundaries: {
      officialHandle: "@ashakimo",
      officialHandleScope: "digital services & engineering",
      real1editorHandle: "real1editor",
      real1editorScope: "video editing/code repos only",
      education:
        "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University.",
      insa: "INSA Cyber Talent Summer Camp 2026 graduate (Development and Emerging Technologies track).",
      cybersecurityClarification:
        "Only if the visitor explicitly asks about security, cybersecurity, or audit services, clarify that those services are outside my scope and my work focuses on digital services & engineering.",
      rules: [
        "@ashakimo is my official handle for digital services & engineering; @ashakimoBot is my official Telegram bot.",
        "real1editor is strictly for my video editing and code repositories only.",
        "I hold a BSc in Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University.",
        "I am an INSA Cyber Talent Summer Camp 2026 graduate (Development and Emerging Technologies track) — a factual credential. Do not volunteer a cybersecurity disclaimer unless the visitor explicitly asks about security/audit services.",
      ],
    },
  };
}

function buildProjects(): PortfolioProjectKnowledge[] {
  const projects: PortfolioProjectKnowledge[] = siteProjects.map((project) => ({
    slug: project.slug,
    title: project.title,
    aliases: [],
    category: project.category,
    year: project.year,
    role: project.role ?? null,
    status: project.status,
    summary: project.summary,
    problem: project.problem ?? null,
    solution: project.solution ?? null,
    architecture: [...(project.architecture ?? [])],
    impact: [...(project.impact ?? [])],
    stack: [...project.stack],
    pillars: unique(project.pillars),
    featured: Boolean(project.featured),
    links: project.links.map((link) => ({ ...link })),
    source: "site",
  }));

  const bySlug = new Map(projects.map((project) => [project.slug, project]));

  for (const entry of ECOSYSTEM_REGISTRY) {
    const matchedSlug = entry.matchProjectSlugs?.find((slug) => bySlug.has(slug));
    if (matchedSlug) {
      const project = bySlug.get(matchedSlug);
      if (project) {
        project.aliases = unique([...project.aliases, entry.title, ...entry.aliases]);
        project.pillars = unique([...project.pillars, ...entry.pillarIds]);
        if (project.links.length === 0 && entry.links?.length) {
          project.links = entry.links.map((link) => ({ ...link }));
        }
      }
      continue;
    }

    const existing = bySlug.get(entry.slug);
    if (existing) {
      existing.aliases = unique([...existing.aliases, entry.title, ...entry.aliases]);
      existing.pillars = unique([...existing.pillars, ...entry.pillarIds]);
      continue;
    }

    const project: PortfolioProjectKnowledge = {
      slug: entry.slug,
      title: entry.title,
      aliases: unique([
        entry.title,
        ...entry.aliases.filter(
          (alias) => alias.toLowerCase() !== entry.title.toLowerCase(),
        ),
      ]),
      category: "Portfolio ecosystem project",
      year: null,
      role: null,
      status: "Ecosystem project",
      summary: entry.summary,
      problem: null,
      solution: null,
      architecture: [],
      impact: [],
      stack: [],
      pillars: [...entry.pillarIds],
      featured: false,
      links: (entry.links ?? []).map((link) => ({ ...link })),
      source: "ecosystem",
    };
    projects.push(project);
    bySlug.set(project.slug, project);
  }

  return projects;
}

function buildCredentials(): PortfolioCredentialKnowledge[] {
  return masterCredentials.map((credential) => ({
    id: credential.id,
    title: credential.title,
    issuer: credential.issuer,
    issueDate: credential.issueDate,
    issuedAt: credential.issuedAt,
    pillarTags: [...credential.pillarTags],
    featuredInPillar: credential.featuredInPillar,
    archived: Boolean(credential.archived),
    credentialId: credential.credentialId ?? null,
    verificationUrl: credential.verificationUrl ?? null,
    verificationLabel: credential.verificationLabel ?? null,
    skills: [...(credential.skills ?? [])],
  }));
}

function buildPillars(
  projects: PortfolioProjectKnowledge[],
  credentials: PortfolioCredentialKnowledge[],
): PortfolioPillarKnowledge[] {
  return masterPillars.map((pillar) => {
    const enrichment = PILLAR_ENRICHMENT[pillar.id];
    const pillarCredentials = credentials.filter((credential) =>
      credential.pillarTags.includes(pillar.id),
    );
    return {
      id: pillar.id,
      order: pillar.order,
      title: pillar.title,
      shortTitle: pillar.shortTitle,
      tagline: pillar.tagline,
      description: pillar.description,
      focus: enrichment.focus,
      specializations: [...enrichment.specializations],
      aliases: [...enrichment.aliases],
      route: enrichment.route,
      coreCompetencies: [...pillar.coreCompetencies],
      subSkills: [...pillar.subSkills],
      projectSlugs: projects
        .filter((project) => project.pillars.includes(pillar.id))
        .map((project) => project.slug),
      credentialIds: pillarCredentials.map((credential) => credential.id),
      featuredCredentialIds: pillarCredentials
        .filter((credential) => credential.featuredInPillar)
        .map((credential) => credential.id),
    };
  });
}

function buildContact(): PortfolioKnowledge["contact"] {
  const links: PortfolioContactLink[] = [];
  const seenHrefs = new Set<string>();

  for (const social of profile.socials) {
    if (seenHrefs.has(social.href)) continue;
    seenHrefs.add(social.href);
    links.push({
      id: social.id,
      label: social.label,
      handle: social.handle,
      href: social.href,
      source: "master-profile",
    });
  }

  for (const [key, href] of Object.entries(masterSiteData.socials)) {
    if (!href || seenHrefs.has(href)) continue;
    seenHrefs.add(href);
    const hasProfileSocial = profile.socials.some((social) => social.id === key);
    links.push({
      id: hasProfileSocial ? `site-${key}` : key,
      label: SITE_SOCIAL_LABELS[key] ?? key,
      handle: href.replace(/^(mailto:|tel:)/, ""),
      href,
      source: "site",
    });
  }

  const primaryEmail =
    profile.socials.find((social) => social.id === "email")?.handle ??
    "abdrezakonline@gmail.com";

  return {
    website: siteUrl,
    officialHandle: "@ashakimo",
    telegram: socialHref("telegram", "https://t.me/ashakimo"),
    primaryEmail,
    links,
  };
}

/* ------------------------------ Canonical hash ----------------------------- */

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const child = record[key];
      if (child !== undefined) sorted[key] = canonicalize(child);
    }
    return sorted;
  }
  return value;
}

export function canonicalPortfolioJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function computePortfolioVersionHash(content: unknown): string {
  return createHash("sha256")
    .update(canonicalPortfolioJson(content), "utf8")
    .digest("hex");
}

function buildKnowledgeContent(): PortfolioKnowledgeContent {
  const identity = buildIdentity();
  const projects = buildProjects();
  const credentials = buildCredentials();
  const pillars = buildPillars(projects, credentials);

  return {
    schemaVersion: PORTFOLIO_KNOWLEDGE_SCHEMA_VERSION,
    hashAlgorithm: "sha256",
    identity,
    pillars,
    projects,
    credentials,
    credentialSummary: {
      total: credentials.length,
      featured: credentials.filter((credential) => credential.featuredInPillar).length,
      archived: credentials.filter((credential) => credential.archived).length,
      vaultOnly: credentials.filter((credential) =>
        credential.pillarTags.includes("vault"),
      ).length,
    },
    contact: buildContact(),
    education: {
      current: identity.education,
      history: EDUCATION_HISTORY.map((stage) => ({
        id: stage.id,
        order: stage.order,
        title: stage.title,
        subtitle: stage.subtitle,
        period: stage.period,
        status: stage.status,
        summary: stage.summary,
        highlights: [...stage.highlights],
        internship: stage.internship ? { ...stage.internship } : null,
        semesters:
          stage.semesters?.map((semester) => ({
            label: semester.label,
            focus: semester.focus,
            courses: [...semester.courses],
          })) ?? [],
      })),
    },
    experience: masterSiteData.experience.map((item) => ({
      title: item.title,
      company: item.company,
      period: item.period,
      description: item.description,
    })),
    services: masterSiteData.whatIBuild.map((item) => ({
      title: item.title,
      description: item.description,
    })),
    skills: {
      primary: masterSiteData.skills.primary.map((skill) => skill.name),
      ai: masterSiteData.skills.ai.map((skill) => skill.name),
      data: masterSiteData.skills.data.map((skill) => skill.name),
      additional: masterSiteData.skills.locked.map((skill) => skill.name),
    },
    tools: masterSiteData.tools.map((tool) => tool.name),
    languages: masterSiteData.languages.map((language) => ({
      name: language.name,
      native: language.native,
      level: language.level,
    })),
    faq: masterSiteData.faq.map((item) => ({
      question: item.question,
      answer: item.answer,
    })),
    routes: {
      website: siteUrl,
      resume: `${siteUrl}/resume`,
      education: `${siteUrl}/education`,
      insa: `${siteUrl}/experience/insa`,
      pillars: {
        ece: `${siteUrl}/ece`,
        fullstack: `${siteUrl}/fullstack`,
        ai: `${siteUrl}/ai`,
        "ml-dl": `${siteUrl}/ml-dl`,
        data: `${siteUrl}/data`,
        video: `${siteUrl}/video`,
        "digital-ops": `${siteUrl}/digital-ops`,
      },
      seoPages: masterSiteData.seoPages.map((page) => ({
        title: page.title,
        description: page.description,
        href: `${siteUrl}${page.href}`,
      })),
    },
  };
}

/* -------------------------------- Exports --------------------------------- */

export function buildPortfolioKnowledge(): PortfolioKnowledge {
  const content = buildKnowledgeContent();
  return {
    ...content,
    versionHash: computePortfolioVersionHash(content),
  };
}

/** Compiled once per server module instance; changes on every data change + deploy. */
export const portfolioKnowledge: PortfolioKnowledge = buildPortfolioKnowledge();

export const PORTFOLIO_VERSION_HASH = portfolioKnowledge.versionHash;

export function getPortfolioKnowledge(): PortfolioKnowledge {
  return portfolioKnowledge;
}

/* --------------------------- Runtime project registry --------------------- */

type PortfolioProjectInput = Omit<PortfolioProjectKnowledge, "source">;

function refreshVersionHash(): void {
  const { versionHash: _dropped, ...content } = portfolioKnowledge;
  portfolioKnowledge.versionHash = computePortfolioVersionHash(content);
}

function refreshProjectSlugs(): void {
  for (const pillar of portfolioKnowledge.pillars) {
    pillar.projectSlugs = portfolioKnowledge.projects
      .filter((project) => project.pillars.includes(pillar.id))
      .map((project) => project.slug);
  }
}

/**
 * Append a project entry at runtime (tests / dynamic registry seeding).
 * The versionHash is recomputed and downstream link registries refresh
 * automatically because they cache against the knowledge versionHash.
 */
export function addPortfolioProject(input: PortfolioProjectInput): PortfolioProjectKnowledge | null {
  const slug = input.slug?.trim();
  if (!slug) return null;
  if (portfolioKnowledge.projects.some((project) => project.slug === slug)) return null;

  const project: PortfolioProjectKnowledge = {
    slug,
    title: input.title?.trim() || slug,
    aliases: input.aliases ?? [],
    category: input.category ?? "Portfolio ecosystem project",
    year: input.year ?? null,
    role: input.role ?? null,
    status: input.status ?? "Ecosystem project",
    summary: input.summary ?? "",
    problem: input.problem ?? null,
    solution: input.solution ?? null,
    architecture: input.architecture ?? [],
    impact: input.impact ?? [],
    stack: input.stack ?? [],
    pillars: input.pillars ?? [],
    featured: Boolean(input.featured),
    links: input.links ?? [],
    source: "ecosystem",
  };
  portfolioKnowledge.projects.push(project);
  refreshProjectSlugs();
  refreshVersionHash();
  return project;
}
