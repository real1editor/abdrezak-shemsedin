/* ==========================================================================
   ABDREZAK SHEMSEDIN — MASTER PORTFOLIO DATA CORE
   Single source of truth for the 7-pillar ecosystem, flagship systems, and
   the Credentials Vault. UI components must read from this file only.
   ========================================================================== */

/* ---------------------------------- Types --------------------------------- */

export type PillarId =
  | "ece"
  | "fullstack"
  | "ai"
  | "ml-dl"
  | "data"
  | "video"
  | "digital-ops";
export type CredentialTag = PillarId | "vault";
export type CredentialFilter = "all" | CredentialTag;
export type SocialId =
  | "github"
  | "linkedin"
  | "credly"
  | "telegram"
  | "linktree"
  | "email";

export interface Education {
  degree: string;
  stream: string;
  institution: string;
  standing: string;
  expectedGraduation: string;
}

export interface SocialLink {
  id: SocialId;
  label: string;
  handle: string;
  href: string;
}

export interface Discipline {
  id: string;
  title: string;
  description: string;
  metric?: string;
  metricLabel?: string;
  href?: string;
}

export interface Profile {
  fullName: string;
  alias: string;
  initials: string;
  headline: string;
  shortHeadline: string;
  philosophy: string;
  philosophyPrinciples: string[];
  bio: string;
  location: string;
  availability: string;
  siteUrl: string;
  avatarUrl: string;
  education: Education;
  socials: SocialLink[];
  disciplines: Discipline[];
}

export interface Pillar {
  id: PillarId;
  order: number;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  coreCompetencies: string[];
  subSkills: string[];
}

export type ProjectStatus = "Live" | "Production build" | "Published";

export interface ProjectLink {
  label: string;
  href: string;
}

export interface Project {
  slug: string;
  title: string;
  category: string;
  year: string;
  role: string;
  status: ProjectStatus;
  summary: string;
  problem: string;
  architecture: string[];
  solution: string;
  impact: string[];
  stack: string[];
  pillars: PillarId[];
  featuredOnHub: boolean;
  links: ProjectLink[];
}

export interface Credential {
  id: string;
  title: string;
  issuer: string;
  /** Human-readable date shown in the UI. */
  issueDate: string;
  /** ISO date used for stable sorting. Approximate years use Jan 1. */
  issuedAt: string;
  pillarTags: CredentialTag[];
  /** true = surfaced on the matching pillar spoke; false = vault-only. */
  featuredInPillar: boolean;
  /** Public credential / badge identifier when one exists. */
  credentialId?: string;
  /** Direct verification link. Local certificate paths are also allowed. */
  verificationUrl?: string;
  verificationLabel: string;
  skills?: string[];
  /** Legacy portfolio certificates kept for completeness. */
  archived?: boolean;
}

export interface InsaExercise {
  title: string;
  format: string;
  focus: string;
  skills: string[];
}

export interface InsaExperience {
  id: string;
  program: string;
  title: string;
  issuer: string;
  standing: string;
  round: string;
  date: string;
  issuedAt: string;
  stream: string;
  summary: string;
  cohort: {
    applicants: string;
    graduates: string;
    context: string;
  };
  ceremonyNote: string;
  exercises: InsaExercise[];
  seminar: {
    title: string;
    summary: string;
    takeaways: string[];
  };
  certificateUrl: string;
  certificateLabel: string;
  highlights: string[];
}

/* --------------------------------- Profile -------------------------------- */

export const profile: Profile = {
  fullName: "Abdrezak Shemsedin Hakimo",
  alias: "real1editor",
  initials: "ASH",
  headline:
    "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University · INSA Cyber Talent Graduate",
  shortHeadline: "ECE Graduate · Full-Stack · AI Systems · Data",
  philosophy:
    "Relentless execution, grounded humility, and engineering excellence (Itqan). Building scalable software, intelligent agents, and visual stories that solve real-world problems.",
  philosophyPrinciples: [
    "Relentless execution over performative productivity.",
    "Grounded humility: measure the result, not the narrative.",
    "Itqan — finish the work to the standard it deserves.",
  ],
  bio: "Abdrezak Shemsedin Hakimo — Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — and an INSA Cyber Talent 5th Round graduate (Nov 2026). I build across the stack: production web platforms, AI agent systems, applied computer-vision pipelines, data products, and visual stories. My work is grounded in engineering fundamentals and judged by whether it solves a real problem. See /education and /experience/insa for the full record.",
  location: "Wolaita Sodo / Butajira, Ethiopia",
  availability: "Open to high-impact engineering roles, collaborations, and select freelance work.",
  siteUrl: "https://abdrezak-shemsedin.vercel.app",
  avatarUrl:
    "https://res.cloudinary.com/thco145k/image/upload/f_auto,q_auto,w_900,h_1100,c_fill/photo_2026-08-31_12-22-01",
  education: {
    degree: "BSc in Electrical & Computer Engineering",
    stream: "Computer Stream",
    institution: "Wolaita Sodo University",
    standing: "Graduating in February 2027",
    expectedGraduation: "February 2027",
  },
  socials: [
    {
      id: "github",
      label: "GitHub",
      handle: "@real1editor",
      href: "https://github.com/real1editor",
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      handle: "in/abdrezak-shemsedin",
      href: "https://www.linkedin.com/in/abdrezak-shemsedin",
    },
    {
      id: "credly",
      label: "Credly",
      handle: "abdrezak-shemsedin",
      href: "https://www.credly.com/users/abdrezak-shemsedin",
    },
    {
      id: "telegram",
      label: "Telegram Bot",
      handle: "https://t.me/ashakimo",
      href: "https://t.me/ashakimo",
    },
    {
      id: "linktree",
      label: "Linktree",
      handle: "real1editor",
      href: "https://linktr.ee/real1editor",
    },
    {
      id: "email",
      label: "Email",
      handle: "abdrezakonline@gmail.com",
      href: "mailto:abdrezakonline@gmail.com",
    },
  ],
  disciplines: [
    {
      id: "chess",
      title: "Tactical Chess",
      description:
        "Pattern recognition, calculation, and calm decision-making under a ticking clock — practiced on Lichess.",
      metric: "Lichess",
      metricLabel: "Active board",
      href: "https://lichess.org",
    },
    {
      id: "draughts",
      title: "Draughts",
      description:
        "Positional patience and forcing-line calculation. A second board for the same strategic muscle.",
      metric: "Board",
      metricLabel: "Discipline",
    },
    {
      id: "sudoku",
      title: "Sudoku & Logic Puzzles",
      description:
        "Constraint satisfaction without a keyboard. Daily reps for deduction, option elimination, and focus.",
      metric: "Daily",
      metricLabel: "Practice",
    },
    {
      id: "wingchun",
      title: "Wing Chun Conditioning",
      description:
        "Structural alignment, economy of motion, and consistent physical conditioning. Discipline that transfers to deep work.",
      metric: "Practice",
      metricLabel: "Physical",
    },
    {
      id: "typing",
      title: "Verified Touch Typing",
      description:
        "Ratatype Silver certificate. Speed is useful; accuracy is the standard.",
      metric: "47 WPM",
      metricLabel: "96.3% accuracy",
      href: "https://ratatype.com/C7013407EN_NEW",
    },
  ],
};

/* ------------------------------ INSA Experience --------------------------- */

export const INSA_EXPERIENCE: InsaExperience = {
  id: "insa-cyber-talent-2026",
  program: "INSA Cyber Talent",
  title: "INSA Cyber Talent — 5th-Round Graduate",
  issuer: "INSA — Information Network Security Administration",
  standing: "5th-Round Graduate",
  round: "5th Round",
  date: "Nov 2026",
  issuedAt: "2026-11-01",
  stream: "Development & Emerging Technologies",
  summary:
    "Completed the INSA Cyber Talent 5th Round in the Development & Emerging Technologies stream (Nov 2026), pairing hands-on security labs with a seminar on equitable access to technology guidance in Ethiopia.",
  cohort: {
    applicants: "14,646+",
    graduates: "1,140",
    context:
      "Selected from 14,646+ applicants and completed as one of 1,140 graduates in the 5th Round cohort.",
  },
  ceremonyNote:
    "Graduation ceremony attended by the Minister, recognizing the 5th Round cohort and the national cyber talent pipeline.",
  exercises: [
    {
      title: "Secure Web Development Lab",
      format: "Hands-on lab",
      focus:
        "Built and reviewed a web application against common security failures: authentication flows, input validation, access control, and dependency hygiene.",
      skills: ["Secure Coding", "Web Security", "Input Validation"],
    },
    {
      title: "Network Traffic & Packet Analysis",
      format: "Hands-on lab",
      focus:
        "Captured and inspected network traffic, applied protocol filters, and identified anomalous patterns in packet-level evidence.",
      skills: ["Wireshark", "TCP/IP", "Traffic Analysis"],
    },
    {
      title: "Linux Systems & Hardening",
      format: "Hands-on lab",
      focus:
        "Worked through Linux users, permissions, services, logs, and a practical hardening baseline for a shared system.",
      skills: ["Linux", "Access Control", "System Hardening"],
    },
    {
      title: "Cryptography & Secure Communications",
      format: "Hands-on lab",
      focus:
        "Exercised hashing, symmetric and asymmetric encryption concepts, TLS/PKI trust chains, and safe key-handling practices.",
      skills: ["Cryptography", "TLS / PKI", "Key Management"],
    },
    {
      title: "Incident Triage & Emerging Tech Risk",
      format: "Tabletop exercise",
      focus:
        "Triaged simulated incident evidence, documented findings, and assessed security and governance risks in emerging technology deployments.",
      skills: ["Incident Response", "Log Analysis", "Risk Assessment"],
    },
  ],
  seminar: {
    title: "Unequal Access to Guidance in Ethiopia's Technology Sector",
    summary:
      "Presented a seminar on the guidance gap in Ethiopia's technology sector: students in underserved regions often lack mentors, career direction, and visible pathways into technical work. The talk connected that gap to practical interventions — community mentorship, accessible learning resources, and stronger links between universities, industry, and public institutions.",
    takeaways: [
      "Guidance is infrastructure: access to mentors and accurate career information shapes who enters technology.",
      "Representation changes what students imagine possible, especially outside major urban centers.",
      "Community-led mentorship and open digital resources can widen the pipeline without waiting for top-down reform.",
    ],
  },
  certificateUrl: "/certs/insa-2026.pdf",
  certificateLabel: "View INSA certificate",
  highlights: [
    "5th-Round Graduate — Nov 2026",
    "Development & Emerging Technologies stream",
    "14,646+ applicants → 1,140 graduates",
    "Minister-attended graduation ceremony",
    "Hands-on security labs and a public seminar",
  ],
};

/* --------------------------- Education Evidence ---------------------------- */

export type EducationStageId =
  | "university"
  | "preparatory"
  | "high-school"
  | "primary"
  | "kg";

export type EducationEvidenceKind =
  | "document"
  | "certificate"
  | "transcript"
  | "photo"
  | "record";

export interface EducationEvidenceSlot {
  id: string;
  label: string;
  description: string;
  /** Expected filename inside the stage's public/education folder. */
  fileName: string;
  /** Public path once the local scan is uploaded; omitted while pending. */
  file?: string;
  status: "pending" | "available";
  kind: EducationEvidenceKind;
}

export interface EducationSemester {
  id: string;
  year: number;
  semester: number;
  label: string;
  focus: string;
  courses: string[];
}

export interface EducationGradeSlot {
  id: string;
  label: string;
  focus: string;
  evidence: EducationEvidenceSlot[];
}

export interface EducationHistoryStage {
  id: EducationStageId;
  order: number;
  title: string;
  subtitle: string;
  period: string;
  status: "current" | "completed";
  summary: string;
  highlights: string[];
  folder: string;
  universityLife?: string[];
  internship?: {
    title: string;
    organization: string;
    period: string;
    description: string;
  };
  semesters?: EducationSemester[];
  grades?: EducationGradeSlot[];
  evidence: EducationEvidenceSlot[];
}

function pendingScan(
  id: string,
  label: string,
  fileName: string,
  description: string,
  kind: EducationEvidenceKind = "document",
): EducationEvidenceSlot {
  return {
    id,
    label,
    description,
    fileName,
    status: "pending",
    kind,
  };
}

export const EDUCATION_HISTORY: EducationHistoryStage[] = [
  {
    id: "university",
    order: 1,
    title: "Wolaita Sodo University",
    subtitle: "BSc in Electrical & Computer Engineering (Computer Stream)",
    period: "2022 — February 2027",
    status: "completed",
    summary:
      "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University. Five-year program structured across 11 semesters of mathematics, hardware, software, networking, AI, and professional practice.",
    highlights: [
      "11-semester course structure",
      "Computer stream specialization",
      "University life: coding clubs and hackathons",
      "Butajira Polytechnic College internship",
      "Expected graduation: February 2027",
    ],
    folder: "/education/university",
    universityLife: [
      "Active in coding clubs and hackathons.",
      "Peer study groups, tutoring, and campus project showcases.",
      "Balanced engineering coursework with applied software and data projects.",
    ],
    internship: {
      title: "ICT & Networking Intern",
      organization: "Butajira Polytechnic College",
      period: "2025 · Three-month internship",
      description:
        "Completed a solo three-month ICT and networking internship and delivered a network asset, switch, port, and cable infrastructure management system used for campus audits.",
    },
    semesters: [
      {
        id: "year-1-sem-1",
        year: 1,
        semester: 1,
        label: "Year 1 · Semester 1",
        focus: "Engineering foundations and first programming exposure.",
        courses: [
          "Mathematics for Engineers I",
          "Physics I",
          "Introduction to Computing",
          "Technical Drawing",
          "Communication Skills I",
        ],
      },
      {
        id: "year-1-sem-2",
        year: 1,
        semester: 2,
        label: "Year 1 · Semester 2",
        focus: "Applied mathematics, electricity, and object-oriented programming.",
        courses: [
          "Mathematics for Engineers II",
          "Physics II",
          "Applied Electricity",
          "Object-Oriented Programming",
          "Communication Skills II",
        ],
      },
      {
        id: "year-2-sem-3",
        year: 2,
        semester: 3,
        label: "Year 2 · Semester 3",
        focus: "Logic, discrete structures, circuits, and data structures.",
        courses: [
          "Discrete Mathematics",
          "Digital Logic Design",
          "Data Structures & Algorithms",
          "Circuit Analysis",
          "Engineering Mechanics",
        ],
      },
      {
        id: "year-2-sem-4",
        year: 2,
        semester: 4,
        label: "Year 2 · Semester 4",
        focus: "Computer architecture, microprocessors, signals, and databases.",
        courses: [
          "Computer Organization & Architecture",
          "Microprocessors & Interfacing",
          "Signals & Systems",
          "Database Systems",
          "Numerical Methods",
        ],
      },
      {
        id: "year-3-sem-5",
        year: 3,
        semester: 5,
        label: "Year 3 · Semester 5",
        focus: "Networking, operating systems, software engineering, and web.",
        courses: [
          "Computer Networks I",
          "Operating Systems",
          "Software Engineering",
          "Probability & Statistics",
          "Web Technologies",
        ],
      },
      {
        id: "year-3-sem-6",
        year: 3,
        semester: 6,
        label: "Year 3 · Semester 6",
        focus: "Advanced networks, AI foundations, embedded systems, and QA.",
        courses: [
          "Computer Networks II",
          "Artificial Intelligence",
          "Embedded Systems",
          "System Administration",
          "Software Testing & QA",
        ],
      },
      {
        id: "year-4-sem-7",
        year: 4,
        semester: 7,
        label: "Year 4 · Semester 7",
        focus: "Machine learning, vision, security, cloud, and research methods.",
        courses: [
          "Machine Learning",
          "Computer Vision",
          "Network Security",
          "Cloud & DevOps Foundations",
          "Research Methods",
        ],
      },
      {
        id: "year-4-sem-8",
        year: 4,
        semester: 8,
        label: "Year 4 · Semester 8",
        focus: "Deep learning, analytics, automation, and digital operations.",
        courses: [
          "Deep Learning",
          "Data Analytics & Visualization",
          "Network Automation",
          "Digital Operations & AI Data",
          "Project I",
        ],
      },
      {
        id: "year-5-sem-9",
        year: 5,
        semester: 9,
        label: "Year 5 · Semester 9",
        focus: "Advanced AI systems, governance, and capstone initiation.",
        courses: [
          "Advanced AI Systems",
          "Applied Computer Vision",
          "Cybersecurity & Governance",
          "Engineering Entrepreneurship",
          "Capstone Project I",
        ],
      },
      {
        id: "year-5-sem-10",
        year: 5,
        semester: 10,
        label: "Year 5 · Semester 10",
        focus: "Operations, professional practice, and capstone delivery.",
        courses: [
          "Digital Operations & QA",
          "Technical Writing & Research",
          "Cloud & Network Operations",
          "Capstone Project II",
          "Professional Ethics",
        ],
      },
      {
        id: "year-5-sem-11",
        year: 5,
        semester: 11,
        label: "Year 5 · Semester 11",
        focus: "Practical attachment, capstone defense, and industry readiness.",
        courses: [
          "Engineering Internship / Practical Attachment",
          "Capstone Defense & Portfolio",
          "Industry Readiness",
          "Exit Exam Preparation",
        ],
      },
    ],
    evidence: [
      pendingScan(
        "university-transcript",
        "Official university transcript",
        "official-transcript.pdf",
        "Cumulative transcript and semester grade reports from Wolaita Sodo University.",
        "transcript",
      ),
      pendingScan(
        "university-semester-reports",
        "Semester grade reports (11 semesters)",
        "semester-grade-reports.pdf",
        "Semester-by-semester grade reports covering the 11-semester course structure.",
        "record",
      ),
      pendingScan(
        "university-enrollment",
        "Enrollment / student ID confirmation",
        "enrollment-verification.pdf",
        "Proof of enrollment and student identification from Wolaita Sodo University.",
      ),
      pendingScan(
        "university-internship",
        "Butajira Polytechnic College internship record",
        "butajira-internship-letter.pdf",
        "Internship completion letter or evaluation for the three-month ICT & networking placement.",
        "certificate",
      ),
      pendingScan(
        "university-coursework",
        "Selected coursework & project evidence",
        "coursework-samples.pdf",
        "Representative coursework, capstone materials, and project documentation.",
      ),
    ],
  },
  {
    id: "preparatory",
    order: 2,
    title: "Preparatory School",
    subtitle: "Grades 11–12 · Natural Science & Mathematics",
    period: "Grades 11–12",
    status: "completed",
    summary:
      "Ethiopian preparatory program focused on natural science and mathematics, leading to the Higher Education Entrance Certificate.",
    highlights: [
      "Grade 11 — natural science foundation",
      "Grade 12 — university entrance preparation",
      "Higher Education Entrance Certificate",
    ],
    folder: "/education/preparatory",
    grades: [
      {
        id: "prep-grade-11",
        label: "Grade 11",
        focus: "Advanced mathematics, physics, chemistry, biology, and English.",
        evidence: [
          pendingScan(
            "preparatory-grade-11",
            "Grade 11 report card",
            "grade-11-report.pdf",
            "Annual Grade 11 results and subject marks.",
            "record",
          ),
        ],
      },
      {
        id: "prep-grade-12",
        label: "Grade 12",
        focus: "University entrance preparation and national examination.",
        evidence: [
          pendingScan(
            "preparatory-grade-12",
            "Grade 12 report card / national exam result",
            "grade-12-result.pdf",
            "Grade 12 results and university entrance examination record.",
            "record",
          ),
        ],
      },
    ],
    evidence: [
      pendingScan(
        "preparatory-entrance-certificate",
        "Higher Education Entrance Certificate",
        "higher-education-entrance-certificate.pdf",
        "Ethiopian Higher Education Entrance Certificate with natural science and mathematics focus.",
        "certificate",
      ),
    ],
  },
  {
    id: "high-school",
    order: 3,
    title: "High School",
    subtitle: "Grades 9–10 · General Secondary Foundation",
    period: "Grades 9–10",
    status: "completed",
    summary:
      "General secondary education covering core sciences, mathematics, languages, and foundational computing.",
    highlights: [
      "Grade 9 — secondary foundation",
      "Grade 10 — subject specialization preparation",
      "High school completion record",
    ],
    folder: "/education/high-school",
    grades: [
      {
        id: "high-school-grade-9",
        label: "Grade 9",
        focus: "Core secondary subjects and study habits.",
        evidence: [
          pendingScan(
            "high-school-grade-9",
            "Grade 9 report card",
            "grade-9-report.pdf",
            "Annual Grade 9 results and subject marks.",
            "record",
          ),
        ],
      },
      {
        id: "high-school-grade-10",
        label: "Grade 10",
        focus: "Secondary completion preparation and national assessment.",
        evidence: [
          pendingScan(
            "high-school-grade-10",
            "Grade 10 report card / national result",
            "grade-10-result.pdf",
            "Grade 10 results and secondary completion assessment.",
            "record",
          ),
        ],
      },
    ],
    evidence: [
      pendingScan(
        "high-school-completion",
        "High school completion record",
        "high-school-completion.pdf",
        "Completion record covering Grades 9–10.",
        "certificate",
      ),
    ],
  },
  {
    id: "primary",
    order: 4,
    title: "Primary School",
    subtitle: "Grades 1–8 · Foundational Education",
    period: "Grades 1–8",
    status: "completed",
    summary:
      "Eight years of primary education covering foundational literacy, numeracy, natural sciences, and social studies, completed with distinction.",
    highlights: [
      "Grades 1–8 evidence slots",
      "Primary school leaving certificate",
      "Completed with distinction",
    ],
    folder: "/education/primary",
    grades: [
      {
        id: "primary-grade-1",
        label: "Grade 1",
        focus: "Early literacy, numeracy, and classroom foundations.",
        evidence: [
          pendingScan(
            "primary-grade-1",
            "Grade 1 report card",
            "grade-1-report.pdf",
            "Grade 1 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-2",
        label: "Grade 2",
        focus: "Reading fluency, arithmetic, and environmental awareness.",
        evidence: [
          pendingScan(
            "primary-grade-2",
            "Grade 2 report card",
            "grade-2-report.pdf",
            "Grade 2 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-3",
        label: "Grade 3",
        focus: "Core literacy, mathematics, and science basics.",
        evidence: [
          pendingScan(
            "primary-grade-3",
            "Grade 3 report card",
            "grade-3-report.pdf",
            "Grade 3 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-4",
        label: "Grade 4",
        focus: "Upper-primary transition and national assessment.",
        evidence: [
          pendingScan(
            "primary-grade-4",
            "Grade 4 report card / assessment",
            "grade-4-report.pdf",
            "Grade 4 results and assessment record.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-5",
        label: "Grade 5",
        focus: "Broadened science, mathematics, and language study.",
        evidence: [
          pendingScan(
            "primary-grade-5",
            "Grade 5 report card",
            "grade-5-report.pdf",
            "Grade 5 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-6",
        label: "Grade 6",
        focus: "Upper-primary science, mathematics, and composition.",
        evidence: [
          pendingScan(
            "primary-grade-6",
            "Grade 6 report card",
            "grade-6-report.pdf",
            "Grade 6 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-7",
        label: "Grade 7",
        focus: "Pre-secondary preparation and integrated science.",
        evidence: [
          pendingScan(
            "primary-grade-7",
            "Grade 7 report card",
            "grade-7-report.pdf",
            "Grade 7 results and teacher remarks.",
            "record",
          ),
        ],
      },
      {
        id: "primary-grade-8",
        label: "Grade 8",
        focus: "Primary completion and national leaving examination.",
        evidence: [
          pendingScan(
            "primary-grade-8",
            "Grade 8 report card / leaving result",
            "grade-8-result.pdf",
            "Grade 8 results and primary school leaving examination record.",
            "record",
          ),
        ],
      },
    ],
    evidence: [
      pendingScan(
        "primary-leaving-certificate",
        "Primary school leaving certificate (Grade 8)",
        "grade-8-leaving-certificate.pdf",
        "Official Grade 8 primary school leaving certificate.",
        "certificate",
      ),
      pendingScan(
        "primary-distinction-award",
        "Primary distinction / award record",
        "primary-award.pdf",
        "Evidence of primary education completion with distinction.",
        "certificate",
      ),
    ],
  },
  {
    id: "kg",
    order: 5,
    title: "Kindergarten (KG)",
    subtitle: "Early Childhood Education",
    period: "Before Grade 1",
    status: "completed",
    summary:
      "Early childhood education foundation: early literacy, numbers, social skills, and school readiness.",
    highlights: [
      "Kindergarten readiness foundation",
      "Early literacy and numeracy",
      "Local KG evidence slots",
    ],
    folder: "/education/kg",
    evidence: [
      pendingScan(
        "kg-completion",
        "KG completion / readiness record",
        "kg-completion-record.pdf",
        "Kindergarten completion record or school readiness note.",
        "record",
      ),
      pendingScan(
        "kg-report",
        "KG report card",
        "kg-report-card.pdf",
        "Kindergarten report card or progress note where available.",
        "record",
      ),
      pendingScan(
        "kg-photo",
        "KG memory photo",
        "kg-photo.jpg",
        "Optional early childhood school photo.",
        "photo",
      ),
    ],
  },
];

/* --------------------------------- Pillars -------------------------------- */

export const pillarOrder = [
  "ece",
  "fullstack",
  "ai",
  "ml-dl",
  "data",
  "video",
  "digital-ops",
] as const satisfies readonly PillarId[];

export const pillars: Pillar[] = [
  {
    id: "ece",
    order: 1,
    title: "Electrical & Computer Engineering",
    shortTitle: "ECE",
    tagline: "Networks, infrastructure, and the systems beneath the software.",
    description:
      "An engineering foundation applied to the physical and logical layers: campus networks, hardware architecture, operating systems, cybersecurity, and audit-grade infrastructure records.",
    coreCompetencies: [
      "Computer Networking",
      "Network Automation",
      "Operating Systems",
      "Hardware Architecture",
      "Cybersecurity",
    ],
    subSkills: [
      "Structured Cabling",
      "Port & Switch Mapping",
      "Asset Auditing",
      "Linux / Kali WSL2",
      "2FA",
    ],
  },
  {
    id: "fullstack",
    order: 2,
    title: "Full-Stack Web & App Development",
    shortTitle: "Full-Stack",
    tagline: "From database schema to shipped interface.",
    description:
      "Production web and mobile products built with strict types, clean data models, and deployment discipline. The goal is not a demo — it is a system people can rely on.",
    coreCompetencies: [
      "Next.js",
      "TypeScript",
      "React",
      "Supabase / PostgreSQL",
      "FastAPI",
      "Android Development",
    ],
    subSkills: [
      "Tailwind CSS",
      "Telegram Bot API & Mini Apps",
      "REST APIs",
      "Git / GitHub CI-CD",
      "QA Software Testing",
    ],
  },
  {
    id: "ai",
    order: 3,
    title: "AI Systems & Agent Engineering",
    shortTitle: "AI Systems",
    tagline: "Agentic systems designed for reliability, not demos.",
    description:
      "AI architecture with guardrails: agent orchestration, retrieval pipelines, evaluation, prompt systems, LLM performance, and security. Built to survive real users and real failure modes.",
    coreCompetencies: [
      "AI Agent Architecture",
      "CrewAI",
      "LLM Performance Engineering",
      "Prompt Engineering",
      "AI Security & Ethics",
    ],
    subSkills: [
      "RAG Pipelines",
      "Model Evaluation",
      "ChatGPT Engineering",
      "Workflow Automation",
    ],
  },
  {
    id: "ml-dl",
    order: 4,
    title: "Machine Learning & Deep Learning",
    shortTitle: "ML / DL",
    tagline: "Perception, recognition, and models that hold up outside the notebook.",
    description:
      "Applied machine learning with a computer-vision bias: face recognition, feature extraction, model prototyping, and evaluation. Notebook experiments are only the beginning.",
    coreCompetencies: [
      "Python",
      "OpenCV",
      "ML Foundations",
      "Computer Vision",
      "Data Modeling",
    ],
    subSkills: [
      "Biometric Recognition",
      "Google Colab",
      "Feature Extraction",
      "Model Prototyping",
    ],
  },
  {
    id: "data",
    order: 5,
    title: "Data Analysis & Visualization",
    shortTitle: "Data",
    tagline: "Raw signals converted into decisions executives can defend.",
    description:
      "Python-driven analysis and clear visual communication: wrangling, statistics, dashboards, and the narrative that turns a table into a decision.",
    coreCompetencies: [
      "Python Data Analytics",
      "Data Visualization",
      "Statistical Analysis",
      "Data Wrangling",
    ],
    subSkills: [
      "Pandas",
      "Matplotlib / Seaborn",
      "Dashboard Design",
      "Excel Analytics",
    ],
  },
  {
    id: "video",
    order: 6,
    title: "Creative Studio & Video Production",
    shortTitle: "Creative Studio",
    tagline: "Story-first motion, edit, and sound built for retention.",
    description:
      "Full-cycle creative production: concept, edit, motion graphics, color, sound, and AI-assisted visuals. Craft in service of the message, not decoration.",
    coreCompetencies: [
      "Adobe Premiere Pro",
      "After Effects",
      "Motion Graphics",
      "CapCut Pro",
      "Visual Storytelling",
    ],
    subSkills: [
      "Color Grading",
      "Sound Design",
      "Short-Form Retention Editing",
      "AI-Assisted Visuals",
      "Canva Pro",
    ],
  },
  {
    id: "digital-ops",
    order: 7,
    title: "Digital Operations, AI Data & QA",
    shortTitle: "Digital Operations",
    tagline:
      "Reliable execution for AI data, QA testing, transcription, and research operations.",
    description:
      "Operational delivery that keeps technical teams moving: QA testing on uTest, AI data review and data entry, transcription and translation, and research support under an R&D Entrepreneurship and Outsourcing Center PLC contract (R&D/EOC/InnC/6217/26), alongside Dala Studio and Gebeya ambassador roles.",
    coreCompetencies: [
      "R&D Entrepreneurship and Outsourcing Center PLC — Contract R&D/EOC/InnC/6217/26",
      "uTest QA Testing",
      "Transcription & Translation",
      "Data Entry & AI Data Operations",
      "Ratatype Typing — 47 WPM, 96.3% accuracy",
      "Dala Studio & Gebeya Ambassador Roles",
    ],
    subSkills: [
      "Manual Test Case Execution & Bug Reporting",
      "AI Data Labeling, Cleaning & QA",
      "English–Amharic Transcription & Translation",
      "Data Entry & Document Processing",
      "Microsoft Office & Google Workspace",
      "Dala Studio Ambassador",
      "Gebeya Ambassador",
    ],
  },
];

export const PILLARS = pillars;

/* --------------------------------- Projects ------------------------------- */

export const projects: Project[] = [
  {
    slug: "enough",
    title: "Enough",
    category: "Android Wellbeing App",
    year: "2026",
    role: "Solo Android Engineer",
    status: "Live",
    summary:
      "A privacy-first Android app that tracks per-app foreground time, warns at 80% of a daily budget, and optionally blocks a tracked app once the budget is spent.",
    problem:
      "Short-form video is designed to dissolve time, and screen-time reports arrive after the binge. The challenge was to give users a calm, opt-in stop signal before “one more” becomes an hour — without an account, cloud profile, or punitive defaults.",
    architecture: [
      "Kotlin and Jetpack Compose UI with an app picker that reads real launcher icons, a daily-budget dashboard, a permission onboarding flow, and an adaptive icon with Android 13+ themed support.",
      "Foreground service polls UsageStatsManager.queryEvents() once per second and accumulates active foreground seconds per tracked app, resetting at local midnight.",
      "Room persists budgets, usage and notification de-duplication flags; Preferences DataStore holds settings. Dependencies are wired manually through AppContainer — no DI framework.",
      "Optional Kick-Out Mode covers the target app with a full-screen BlockerActivity and a single Exit to Home action, guarded by a cooldown friction lock; BootReceiver restores monitoring after reboot.",
      "GitHub Actions compiles, tests, lints and packages the debug APK; tagged releases build, sign, verify and publish the APK with a SHA-256 checksum. A static Vercel landing page serves the product site and release links.",
    ],
    solution:
      "Pick an app, set a daily budget, and get a quiet 80% heads-up followed by a high-priority limit alert. Users who opt in can also let a full-screen blocker cover the app at the limit. Usage never leaves the device, and notification-only mode works without overlay permission.",
    impact: [
      "Delivers a stop signal before the budget ends instead of a post-binge report.",
      "Keeps budgets, usage and lock state local — no account, cloud profile, ads or tracking SDKs.",
      "Ships a signed v1.1.0 APK with a verified SHA-256 checksum and an automated release workflow.",
      "Backed by 25 JVM unit tests across budget evaluation, cooldown policy, elapsed-time formatting and repository state, with a clean Android lint run.",
    ],
    stack: [
      "Kotlin",
      "Jetpack Compose",
      "Android SDK",
      "Room",
      "Preferences DataStore",
      "UsageStatsManager",
      "Foreground Service",
      "GitHub Actions",
      "Vercel",
    ],
    pillars: ["fullstack"],
    featuredOnHub: true,
    links: [
      { label: "Live website", href: "https://enough-delta-wine.vercel.app/" },
      { label: "Source", href: "https://github.com/real1editor/enough" },
    ],
  },
  {
    slug: "nurotewedede",
    title: "NuroTewedede",
    category: "Civic Commerce Platform",
    year: "2026",
    role: "Founder & Full-Stack Architect",
    status: "Live",
    summary:
      "A full-stack platform connecting regional farming woredas directly to neighborhood Iddir halls to mitigate food inflation in Ethiopia.",
    problem:
      "Regional producers and neighborhood Iddir halls were separated by layers of intermediaries, opaque pricing, and fragmented supply signals. The result was avoidable food inflation for households and weak bargaining power for farmers.",
    architecture: [
      "Next.js App Router and TypeScript front end with a low-friction, mobile-first ordering flow.",
      "Supabase / PostgreSQL schema modeling woredas, producers, halls, listings, and orders with row-level access rules.",
      "Role-aware dashboards for producers and hall coordinators, with server-side validation and realtime inventory updates.",
    ],
    solution:
      "A direct producer-to-hall marketplace that replaces the informal chain with a transparent digital procurement flow — from woreda listing to hall order.",
    impact: [
      "Establishes a direct trade channel between woreda producers and neighborhood Iddir halls.",
      "Reduces intermediary markup and makes local food pricing more legible.",
      "Gives community institutions a repeatable digital procurement workflow.",
    ],
    stack: ["Next.js", "TypeScript", "Tailwind CSS", "Supabase", "PostgreSQL"],
    pillars: ["fullstack", "data"],
    featuredOnHub: true,
    links: [
      { label: "Live platform", href: "https://nurotewedede.vercel.app" },
    ],
  },
  {
    slug: "butajira-polytechnic-net",
    title: "Butajira Polytechnic Net Management",
    category: "ICT Operations System",
    year: "2025",
    role: "Solo Developer — 3-Month ICT & Networking Internship",
    status: "Live",
    summary:
      "Enterprise web app built during a solo 3-month ICT & Networking internship to track and audit campus switches, cables, and ports.",
    problem:
      "Campus network assets were tracked across disconnected spreadsheets and memory. Port ownership, cable runs, switch inventory, and audit history were slow to verify and easy to lose.",
    architecture: [
      "Next.js and TypeScript operations console backed by Supabase / PostgreSQL.",
      "Relational asset graph: campus ΓåÆ building ΓåÆ rack ΓåÆ switch ΓåÆ port ΓåÆ cable ΓåÆ endpoint.",
      "Audit-ready records for port status, switch inventory, cable runs, and asset ownership.",
    ],
    solution:
      "A single network-management workspace where physical infrastructure is modeled as structured data and every port has a traceable record.",
    impact: [
      "Replaced fragmented spreadsheets with one auditable source of truth.",
      "Made switch, cable, and port audits repeatable instead of tribal knowledge.",
      "Delivered end-to-end within a solo three-month internship window.",
    ],
    stack: [
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "Supabase",
      "PostgreSQL",
      "Network Auditing",
    ],
    pillars: ["ece", "fullstack"],
    featuredOnHub: true,
    links: [
      {
        label: "Live system",
        href: "https://butajira-polytechnic-net.vercel.app",
      },
    ],
  },
  {
    slug: "biometric-attendance",
    title: "Biometric Face Recognition Attendance System",
    category: "Applied ML System",
    year: "2026",
    role: "ML & Backend Engineer",
    status: "Production build",
    summary:
      "Real-time facial recognition attendance pipeline built with Python, OpenCV, and FastAPI.",
    problem:
      "Manual attendance is slow, proxy-prone, and difficult to audit. Institutions need a fast check-in path with a verifiable record behind every entry.",
    architecture: [
      "Python and OpenCV capture pipeline with face detection, alignment, and embedding extraction.",
      "FastAPI inference service exposing enrollment and recognition endpoints.",
      "Attendance ledger with timestamped match events, confidence thresholds, and reviewable records.",
    ],
    solution:
      "A real-time recognition pipeline that turns a camera stream into a clean attendance event — with explicit confidence handling instead of silent guesses.",
    impact: [
      "Removes manual roll-call friction from attendance capture.",
      "Creates auditable, timestamped records for every recognized entry.",
      "Establishes a reusable computer-vision pipeline for future biometric systems.",
    ],
    stack: [
      "Python",
      "OpenCV",
      "FastAPI",
      "NumPy",
      "Computer Vision",
      "REST APIs",
    ],
    pillars: ["ml-dl", "ai", "fullstack"],
    featuredOnHub: true,
    links: [],
  },
  {
    slug: "real1editor-bot",
    title: "@real1editorbot & Telegram Mini App",
    category: "Automation Product",
    year: "2026",
    role: "Bot & Mini App Developer",
    status: "Live",
    summary:
      "Interactive Telegram bot and embedded web Mini App for mobile workflow automation.",
    problem:
      "Mobile workflows are fragmented across apps and tabs. Users need fast, conversational access to tools without installing and learning another native app.",
    architecture: [
      "Telegram Bot API command layer with persistent per-user state and guarded command handlers.",
      "Embedded Telegram Mini App built with Next.js, TypeScript, and the Telegram WebApp SDK.",
      "Automation jobs routed to serverless endpoints with idempotent handlers and explicit failure states.",
    ],
    solution:
      "A conversational front door plus an embedded Mini App: quick actions happen in chat, richer workflows open inside Telegram.",
    impact: [
      "Ships a mobile workflow surface with zero app-store install friction.",
      "Combines conversational speed with a real web UI for complex actions.",
      "Provides a reusable bot-and-Mini-App pattern for future automation products.",
    ],
    stack: [
      "Telegram Bot API",
      "Telegram Mini Apps",
      "Next.js",
      "TypeScript",
      "Serverless",
    ],
    pillars: ["fullstack", "ai"],
    featuredOnHub: true,
    links: [{ label: "Open the bot", href: "https://t.me/real1editorbot" }],
  },
  {
    slug: "astropull-animation",
    title: "Astropull Animation Video",
    category: "Motion Production",
    year: "2026",
    role: "Motion Designer & Editor",
    status: "Published",
    summary:
      "Full-cycle motion production and AI-assisted visual storytelling for a short-form animation piece.",
    problem:
      "A concept needed a polished visual narrative without a full studio pipeline or a large production team.",
    architecture: [
      "Script, storyboard, and shot planning before a single frame was animated.",
      "After Effects and Premiere Pro compositing, timing, sound design, and final grade.",
      "AI-assisted visual generation used as a supporting asset layer — never as a substitute for story.",
    ],
    solution:
      "A complete short-form animation pipeline owned end-to-end: concept, visual system, motion, sound, and delivery.",
    impact: [
      "Delivered a complete animation from concept to publish.",
      "Proved a lean, AI-assisted production workflow without sacrificing finish.",
      "Expanded the creative studio capability beyond editing into full motion design.",
    ],
    stack: [
      "Adobe Premiere Pro",
      "After Effects",
      "Motion Graphics",
      "AI-Assisted Visuals",
    ],
    pillars: ["video"],
    featuredOnHub: false,
    links: [
      { label: "Watch on YouTube", href: "https://youtu.be/Sl0Jd4F4Gyg" },
    ],
  },
  {
    slug: "rosemary-oil-promo",
    title: "Rosemary Oil Company Promo",
    category: "Commercial Creative",
    year: "2026",
    role: "Editor & Creative Producer",
    status: "Published",
    summary:
      "Commercial social media ad creative for a rosemary oil brand.",
    problem:
      "A natural-products brand needed scroll-stopping social creative that communicated product value quickly and felt premium on a phone screen.",
    architecture: [
      "Short-form concept and hook design built around the first three seconds.",
      "CapCut Pro and Premiere edit with color grading, sound design, and clean captions.",
      "Platform-native aspect ratios and retention-first pacing for social feeds.",
    ],
    solution:
      "A compact commercial edit that pairs product close-ups with a clear visual rhythm and a direct call to action.",
    impact: [
      "Delivered publish-ready commercial creative for social distribution.",
      "Built a repeatable short-form ad workflow from concept to final cut.",
      "Extended the studio portfolio into brand and product storytelling.",
    ],
    stack: ["CapCut Pro", "Premiere Pro", "Color Grading", "Sound Design"],
    pillars: ["video"],
    featuredOnHub: false,
    links: [
      { label: "Watch on YouTube", href: "https://youtu.be/tt7q2jvk6-A" },
    ],
  },
];

/* ------------------------------- Credentials ------------------------------ */
/*
  HOW TO APPEND A NEW CREDENTIAL
  --------------------------------------------------------------------------
  1. Copy any object below.
  2. Give it a unique kebab-case `id`.
  3. Set `pillarTags` to one or more of: ece | fullstack | ai | ml-dl | data |
     video | digital-ops | vault.
  4. Set `featuredInPillar: true` to surface it on the matching spoke page,
     or false to keep it vault-only.
  5. Add the public `credentialId` and a direct `verificationUrl` when one
     exists. Never invent a verification link.
  6. Keep `issuedAt` as an ISO date for stable sorting; `issueDate` is the
     human-readable label rendered in the vault.
  The UI, filters, counts, and pillar pages update automatically.
*/

export const credentials: Credential[] = [
  /* -------------------- Spoke-featured: AI / ML / Credly ------------------- */
  {
    id: "oreilly-ml-data-science-genai",
    title: "ML, Data Science & GenAI",
    issuer: "O'Reilly Media",
    issueDate: "22 May 2026",
    issuedAt: "2026-05-22",
    pillarTags: ["ml-dl", "data", "ai"],
    featuredInPillar: true,
    credentialId: "98950b0f-6345-4756-903d-d30cc597caf0",
    verificationUrl:
      "https://www.credly.com/badges/98950b0f-6345-4756-903d-d30cc597caf0",
    verificationLabel: "Verify on Credly",
    skills: ["Python", "Machine Learning", "Data Science", "Generative AI"],
  },
  {
    id: "oreilly-ai-engineering-masterclass",
    title: "AI Engineering Masterclass",
    issuer: "O'Reilly Media",
    issueDate: "07 May 2026",
    issuedAt: "2026-05-07",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "c7b43b17-e0da-4f4d-89e9-3baedf7c30c5",
    verificationUrl:
      "https://www.credly.com/badges/c7b43b17-e0da-4f4d-89e9-3baedf7c30c5",
    verificationLabel: "Verify on Credly",
    skills: ["AI Engineering", "Python", "TensorFlow", "PyTorch"],
  },
  {
    id: "oreilly-effective-chatgpt-prompts",
    title: "Effective ChatGPT Prompts",
    issuer: "O'Reilly Media",
    issueDate: "15 Apr 2026",
    issuedAt: "2026-04-15",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "c077e548-a7a8-44bf-8d7b-af7071272a46",
    verificationUrl:
      "https://www.credly.com/badges/c077e548-a7a8-44bf-8d7b-af7071272a46",
    verificationLabel: "Verify on Credly",
    skills: ["Prompt Engineering", "ChatGPT", "LLMs"],
  },
  {
    id: "oreilly-ai-agents-basics-advanced",
    title: "AI Agents: Basics to Advanced",
    issuer: "O'Reilly Media",
    issueDate: "09 Mar 2026",
    issuedAt: "2026-03-09",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "f9975f12-4910-4e9d-866b-24149fd03114",
    verificationUrl:
      "https://www.credly.com/badges/f9975f12-4910-4e9d-866b-24149fd03114",
    verificationLabel: "Verify on Credly",
    skills: ["AI Agents", "n8n", "Workflow Automation"],
  },
  {
    id: "oreilly-ai-ml-foundations",
    title: "AI & ML Foundations",
    issuer: "O'Reilly Media",
    issueDate: "25 Feb 2026",
    issuedAt: "2026-02-25",
    pillarTags: ["ece", "ai", "ml-dl"],
    featuredInPillar: true,
    credentialId: "e541fd6d-84fe-484e-b161-34e8a4b4bbc3",
    verificationUrl:
      "https://www.credly.com/badges/e541fd6d-84fe-484e-b161-34e8a4b4bbc3",
    verificationLabel: "Verify on Credly",
    skills: ["AI", "Machine Learning", "Python", "TensorFlow"],
  },
  {
    id: "oreilly-ai-security-ethics",
    title: "AI Security & Ethics",
    issuer: "O'Reilly Media",
    issueDate: "20 Feb 2026",
    issuedAt: "2026-02-20",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "719d0670-f8ec-4bcf-ac35-d012397826e9",
    verificationUrl:
      "https://www.credly.com/badges/719d0670-f8ec-4bcf-ac35-d012397826e9",
    verificationLabel: "Verify on Credly",
    skills: ["AI Security", "Responsible AI", "Data Privacy"],
  },
  {
    id: "oreilly-ai-agents-crewai",
    title: "AI Agents with CrewAI",
    issuer: "O'Reilly Media",
    issueDate: "18 Feb 2026",
    issuedAt: "2026-02-18",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "be973005-d399-46e4-b95a-64c1fbea559f",
    verificationUrl:
      "https://www.credly.com/badges/be973005-d399-46e4-b95a-64c1fbea559f",
    verificationLabel: "Verify on Credly",
    skills: ["CrewAI", "AI Agents", "LLMs"],
  },
  {
    id: "oreilly-chatgpt-engineering",
    title: "ChatGPT Engineering",
    issuer: "O'Reilly Media",
    issueDate: "01 Feb 2026",
    issuedAt: "2026-02-01",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "89e425b7-2a3d-4c86-943b-44b9e3c99639",
    verificationUrl:
      "https://www.credly.com/badges/89e425b7-2a3d-4c86-943b-44b9e3c99639",
    verificationLabel: "Verify on Credly",
    skills: ["Prompt Engineering", "ChatGPT", "Workflow Automation"],
  },
  {
    id: "oreilly-chatgpt-engineering-essentials",
    title: "ChatGPT Engineering Essentials",
    issuer: "O'Reilly Media",
    issueDate: "31 Jan 2026",
    issuedAt: "2026-01-31",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "cf03588f-fab1-48a3-a8ae-0a7c8ca60339",
    verificationUrl:
      "https://www.credly.com/badges/cf03588f-fab1-48a3-a8ae-0a7c8ca60339",
    verificationLabel: "Verify on Credly",
    skills: ["Prompt Engineering", "ChatGPT", "Generative AI"],
  },
  {
    id: "oreilly-llms-prompt-engineering",
    title: "LLMs and Prompt Engineering",
    issuer: "O'Reilly Media",
    issueDate: "29 Jan 2026",
    issuedAt: "2026-01-29",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "70848d86-16c3-4ac3-87bc-dbafb9170a3a",
    verificationUrl:
      "https://www.credly.com/badges/70848d86-16c3-4ac3-87bc-dbafb9170a3a",
    verificationLabel: "Verify on Credly",
    skills: ["LLMs", "Prompt Engineering", "NLP"],
  },
  {
    id: "oreilly-llm-performance-engineering",
    title: "LLM Performance Engineering",
    issuer: "O'Reilly Media",
    issueDate: "25 Jan 2026",
    issuedAt: "2026-01-25",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "7a168268-33d4-4cf2-848f-cd9f9ae2a501",
    verificationUrl:
      "https://www.credly.com/badges/7a168268-33d4-4cf2-848f-cd9f9ae2a501",
    verificationLabel: "Verify on Credly",
    skills: ["LLM Performance", "Model Evaluation", "Optimization"],
  },
  {
    id: "oreilly-generative-ai-basics",
    title: "Generative AI Basics",
    issuer: "O'Reilly Media",
    issueDate: "23 Jan 2026",
    issuedAt: "2026-01-23",
    pillarTags: ["ai", "ml-dl"],
    featuredInPillar: true,
    credentialId: "a8c2aa80-e1cb-4c2a-a29f-f0edf22a7947",
    verificationUrl:
      "https://www.credly.com/badges/a8c2aa80-e1cb-4c2a-a29f-f0edf22a7947",
    verificationLabel: "Verify on Credly",
    skills: ["Generative AI", "AI Fundamentals"],
  },
  {
    id: "oreilly-generative-ai-intro",
    title: "Generative AI Intro",
    issuer: "O'Reilly Media",
    issueDate: "23 Jan 2026",
    issuedAt: "2026-01-23",
    pillarTags: ["ai", "ml-dl"],
    featuredInPillar: true,
    credentialId: "71b23a1c-92c6-4b76-b314-5d2cdee04ff5",
    verificationUrl:
      "https://www.credly.com/badges/71b23a1c-92c6-4b76-b314-5d2cdee04ff5",
    verificationLabel: "Verify on Credly",
    skills: ["Generative AI", "AI Fundamentals"],
  },

  /* --------------------------- Udacity Nanodegrees ------------------------- */
  {
    id: "udacity-data-analysis-fundamentals",
    title: "Data Analysis Fundamentals Nanodegree",
    issuer: "Udacity",
    issueDate: "08 Feb 2026",
    issuedAt: "2026-02-08",
    pillarTags: ["data"],
    featuredInPillar: true,
    credentialId: "1ea3f2ba-052a-11f1-8956-ab19658074e8",
    verificationUrl:
      "https://udacity.com/certificate/e/1ea3f2ba-052a-11f1-8956-ab19658074e8",
    verificationLabel: "Verify on Udacity",
    skills: ["Python", "Pandas", "Data Analysis"],
  },
  {
    id: "udacity-android-developer-fundamentals",
    title: "Android Developer Fundamentals Nanodegree",
    issuer: "Udacity",
    issueDate: "21 May 2026",
    issuedAt: "2026-05-21",
    pillarTags: ["fullstack"],
    featuredInPillar: true,
    credentialId: "e6c5c088-54f9-11f1-a16a-e3941183f4f7",
    verificationUrl:
      "https://udacity.com/certificate/e/e6c5c088-54f9-11f1-a16a-e3941183f4f7",
    verificationLabel: "Verify on Udacity",
    skills: ["Android", "Kotlin", "Mobile Development"],
  },
  {
    id: "udacity-ai-fundamentals",
    title: "AI Fundamentals Nanodegree",
    issuer: "Udacity",
    issueDate: "22 Dec 2025",
    issuedAt: "2025-12-22",
    pillarTags: ["ai", "ml-dl"],
    featuredInPillar: true,
    credentialId: "82b115d4-df5b-11f0-9cfb-0f2aedf4692b",
    verificationUrl:
      "https://udacity.com/certificate/e/82b115d4-df5b-11f0-9cfb-0f2aedf4692b",
    verificationLabel: "Verify on Udacity",
    skills: ["AI", "Machine Learning", "Python"],
  },
  {
    id: "udacity-programming-fundamentals",
    title: "Programming Fundamentals Nanodegree",
    issuer: "Udacity",
    issueDate: "08 Feb 2026",
    issuedAt: "2026-02-08",
    pillarTags: ["fullstack"],
    featuredInPillar: true,
    credentialId: "5b87dbfc-0529-11f1-8cbd-fb4ee07d1612",
    verificationUrl:
      "https://udacity.com/certificate/e/5b87dbfc-0529-11f1-8cbd-fb4ee07d1612",
    verificationLabel: "Verify on Udacity",
    skills: ["Programming", "Python", "Problem Solving"],
  },

  /* --------------------- Spoke-featured: programs / labs ------------------- */
  {
    id: "insa-2026",
    title: "INSA Cyber Talent — 5th-Round Graduate (2026)",
    issuer: "INSA — Information Network Security Administration",
    issueDate: "Nov 2026",
    issuedAt: "2026-11-01",
    pillarTags: ["fullstack", "ai"],
    featuredInPillar: true,
    verificationUrl: "/certs/insa-2026.pdf",
    verificationLabel: "View certificate",
    skills: ["Cybersecurity", "Secure Development", "Emerging Technologies"],
  },
  {
    id: "udara-agentic-ai-workshop",
    title: "Agentic AI Workshop — 97% Score",
    issuer: "The Udara Project",
    issueDate: "2026",
    issuedAt: "2026-06-01",
    pillarTags: ["ai"],
    featuredInPillar: true,
    credentialId: "cmriv5kh207w1l4l7mg8xjsk7",
    verificationLabel: "Credential ID",
    skills: ["AI Agents", "Agentic Workflows", "AI Systems"],
  },
  {
    id: "florida-university-yeeap-ai",
    title: "YEEAP — 6-Week AI Training",
    issuer: "Florida University Southeast",
    issueDate: "2026",
    issuedAt: "2026-03-01",
    pillarTags: ["ai", "ml-dl"],
    featuredInPillar: true,
    verificationUrl: "/certs/yeeap-ai.pdf",
    verificationLabel: "View program record",
    skills: ["AI", "Machine Learning", "Applied AI"],
  },
  {
    id: "infnova-orange-data-analytics-python",
    title: "Data Analytics & Visualization Using Python",
    issuer: "INFNOVA & Orange Digital Center",
    issueDate: "2025",
    issuedAt: "2025-09-01",
    pillarTags: ["data"],
    featuredInPillar: true,
    verificationUrl: "/certs/infnova-data.pdf",
    verificationLabel: "View program record",
    skills: ["Python", "Data Analytics", "Visualization"],
  },
  {
    id: "edinburgh-coursera-video-online-courses",
    title: "How to Create Video for Online Courses",
    issuer: "University of Edinburgh / Coursera",
    issueDate: "2025",
    issuedAt: "2025-05-01",
    pillarTags: ["video"],
    featuredInPillar: true,
    credentialId: "AK6GW6RVVE7S",
    verificationUrl: "https://coursera.org/verify/AK6GW6RVVE7S",
    verificationLabel: "Verify on Coursera",
    skills: ["Video Production", "Online Learning", "Visual Communication"],
  },
  {
    id: "eshe-ops103-multimedia-development",
    title: "OPS103 — Multimedia Development",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-10-01",
    pillarTags: ["video"],
    featuredInPillar: true,
    credentialId: "e0f369deb1964ea1aae1f30ab2b26ff1",
    verificationLabel: "Program record",
    skills: ["Multimedia", "Digital Content", "Visual Production"],
  },
  {
    id: "eshe-ce106-keeping-yourself-safe-online",
    title: "CE106 — Keeping Yourself Safe Online",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-08-01",
    pillarTags: ["ece"],
    featuredInPillar: true,
    credentialId: "89b59f82f33e404ea59874236ccd1871",
    verificationLabel: "Program record",
    skills: ["Cybersecurity", "Digital Safety", "2FA"],
  },

  /* ------------------------- Vault-only credentials ----------------------- */
  {
    id: "ratatype-silver-typing",
    title: "Ratatype Silver Typing Certificate",
    issuer: "Ratatype",
    issueDate: "Aug 2024",
    issuedAt: "2024-08-01",
    pillarTags: ["vault", "digital-ops"],
    featuredInPillar: true,
    credentialId: "C7013407EN_NEW",
    verificationUrl: "https://ratatype.com/C7013407EN_NEW",
    verificationLabel: "Verify on Ratatype",
    skills: ["Touch Typing", "47 WPM", "96.3% Accuracy"],
  },
  {
    id: "eshe-dls106-ai-essentials",
    title: "DLS106 — AI Essentials",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-09-01",
    pillarTags: ["vault", "ai", "digital-ops"],
    featuredInPillar: true,
    verificationLabel: "Program record",
    skills: ["AI Fundamentals", "Generative AI"],
  },
  {
    id: "eshe-dls104-writing-ms-word",
    title: "DLS104 — Writing Well Using MS Word",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-07-01",
    pillarTags: ["vault", "digital-ops"],
    featuredInPillar: true,
    verificationLabel: "Program record",
    skills: ["Technical Writing", "Microsoft Word"],
  },
  {
    id: "eshe-dls105-presenting-powerpoint",
    title: "DLS105 — Presenting Using PowerPoint",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-07-01",
    pillarTags: ["vault", "digital-ops"],
    featuredInPillar: true,
    verificationLabel: "Program record",
    skills: ["Presentation Design", "Communication"],
  },
  {
    id: "eshe-dls101-outlook-essentials",
    title: "DLS101 — Outlook Essentials",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-06-01",
    pillarTags: ["vault", "digital-ops"],
    featuredInPillar: true,
    verificationLabel: "Program record",
    skills: ["Email Management", "Microsoft Outlook"],
  },
  {
    id: "eshe-dls102-video-conferencing-teams",
    title: "DLS102 — Video Conferencing with Teams",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-06-01",
    pillarTags: ["vault", "digital-ops"],
    featuredInPillar: true,
    verificationLabel: "Program record",
    skills: ["Microsoft Teams", "Remote Collaboration"],
  },
  {
    id: "eshe-2fa101-two-factor-authentication",
    title: "2FA101 — Two-Factor Authentication",
    issuer: "e-SHE",
    issueDate: "2024",
    issuedAt: "2024-05-01",
    pillarTags: ["vault", "ece"],
    featuredInPillar: false,
    verificationLabel: "Program record",
    skills: ["2FA", "Account Security", "Cybersecurity"],
  },

  /* ---------------- Archive: pre-2026 certificates on file ---------------- */
  {
    id: "freecodecamp-data-analytics-python",
    title: "Data Analytics with Python",
    issuer: "freeCodeCamp",
    issueDate: "2024",
    issuedAt: "2024-04-01",
    pillarTags: ["vault", "data", "digital-ops"],
    featuredInPillar: false,
    verificationUrl: "/certs/data-analytics.png",
    verificationLabel: "View certificate",
    skills: ["Python", "Data Analysis"],
    archived: true,
  },
  {
    id: "freecodecamp-responsive-web-design",
    title: "Responsive Web Design",
    issuer: "freeCodeCamp",
    issueDate: "2023",
    issuedAt: "2023-09-01",
    pillarTags: ["vault", "fullstack"],
    featuredInPillar: false,
    verificationUrl: "/certs/responsive-web.png",
    verificationLabel: "View certificate",
    skills: ["HTML", "CSS", "Responsive Design"],
    archived: true,
  },
  {
    id: "freecodecamp-javascript-algorithms",
    title: "JavaScript Algorithms & Data Structures",
    issuer: "freeCodeCamp",
    issueDate: "2023",
    issuedAt: "2023-10-01",
    pillarTags: ["vault", "fullstack"],
    featuredInPillar: false,
    verificationUrl: "/certs/js-algorithms.png",
    verificationLabel: "View certificate",
    skills: ["JavaScript", "Algorithms", "Data Structures"],
    archived: true,
  },
  {
    id: "cisco-cybersecurity-fundamentals",
    title: "Cybersecurity Fundamentals",
    issuer: "Cisco Networking Academy",
    issueDate: "2024",
    issuedAt: "2024-03-01",
    pillarTags: ["vault", "ece"],
    featuredInPillar: false,
    verificationUrl: "/certs/cybersecurity.png",
    verificationLabel: "View certificate",
    skills: ["Cybersecurity", "Network Security"],
    archived: true,
  },
];

/* --------------------------------- Helpers -------------------------------- */

export const credentialTagLabels: Record<CredentialTag, string> = {
  ece: "ECE",
  fullstack: "Full-Stack",
  ai: "AI",
  "ml-dl": "ML / DL",
  data: "Data",
  video: "Video",
  "digital-ops": "Digital Ops",
  vault: "Vault",
};

export const credentialFilters: { id: CredentialFilter; label: string }[] = [
  { id: "all", label: "ALL" },
  { id: "ece", label: "ECE" },
  { id: "fullstack", label: "FULLSTACK" },
  { id: "ai", label: "AI" },
  { id: "ml-dl", label: "ML-DL" },
  { id: "data", label: "DATA" },
  { id: "video", label: "VIDEO" },
  { id: "digital-ops", label: "DIGITAL OPS" },
  { id: "vault", label: "VAULT" },
];

export const featuredProjects = projects.filter((project) => project.featuredOnHub);

export const spokeCredentials = credentials.filter(
  (credential) => credential.featuredInPillar,
);

export const vaultOnlyCredentials = credentials.filter((credential) =>
  credential.pillarTags.includes("vault"),
);

export const recentCredentials = [...credentials]
  .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
  .slice(0, 4);

export function getPillarById(id: string): Pillar | undefined {
  return pillars.find((pillar) => pillar.id === id);
}

export function getSocialHref(id: SocialId): string {
  return profile.socials.find((social) => social.id === id)?.href ?? profile.siteUrl;
}

export function getPillarProjects(pillarId: PillarId): Project[] {
  return projects.filter((project) => project.pillars.includes(pillarId));
}

const PINNED_PILLAR_CREDENTIALS: Partial<Record<PillarId, string>> = {
  fullstack: "insa-2026",
  ai: "insa-2026",
};

export function getPillarCredentials(pillarId: PillarId): Credential[] {
  const matches = credentials.filter(
    (credential) =>
      credential.featuredInPillar &&
      credential.pillarTags.includes(pillarId),
  );
  const pinnedId = PINNED_PILLAR_CREDENTIALS[pillarId];
  if (!pinnedId) return matches;
  return [...matches].sort((a, b) =>
    a.id === pinnedId ? -1 : b.id === pinnedId ? 1 : 0,
  );
}

export function getCredentialCountForPillar(pillarId: PillarId): number {
  return getPillarCredentials(pillarId).length;
}
