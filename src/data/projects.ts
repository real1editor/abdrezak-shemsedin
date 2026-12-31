import { PortfolioData } from "@/types/portfolio";

export const portfolioData: PortfolioData = {
  firstName: "Abdrezak",
  lastName: "Shemsedin",
  name: "Abdrezak Shemsedin",
  shortName: "Abdrezak Shemsedin",
  initials: "AS",
  role: "Full-Stack Developer",
  roleShort: "Full-Stack Developer",
  bio: "I hold a BSc in Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — and I'm a Full-Stack Developer & AI Systems Engineer. Architecting high-performance web applications, scalable Supabase systems, and production-ready Python pipelines for modern digital products. This portfolio showcases my work as an Ethiopian engineer dedicated to building efficient, high-impact software for local and global users.",
  profilePhoto:
    "https://res.cloudinary.com/thco145k/image/upload/f_auto,q_auto,w_800,h_1000,c_fill/photo_2026-08-31_12-22-01",
  about: [
    "I hold a BSc in Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University. Engineering fundamentals meet modern web, AI, and data engineering in everything I ship.",
    "My main areas are full-stack web development, mobile app development, e-commerce platforms, SaaS products, AI/ML integration, and data analysis with Python.",
    "I work with Next.js, React, TypeScript, Tailwind CSS, JavaScript, Supabase, Python, and Git to build fast, reliable, production-ready systems.",
    "I use AI/ML tooling like TensorFlow, scikit-learn, OpenAI API, and LangChain alongside data tooling like NumPy, Pandas, Matplotlib, and Seaborn — shipping through Git, GitHub, Vercel, and VS Code.",
    "I am building my experience through real projects in Ethiopia, including e-commerce platforms, tourism websites, analytics dashboards, AI-powered tools, and student-focused apps.",
  ],
  availability: "Available for new projects",
  location: "Wolaita Sodo, Ethiopia",
  resumeUrl: "/resume",
  socials: {
    github: "https://github.com/real1editor",
    linkedin: "https://www.linkedin.com/in/abdrezak-shemsedin",
    upwork: "https://www.upwork.com/freelancers/abdrezak",
    email: "real1editor@gmail.com",
    telegram: "https://t.me/ashakimo",
    phone: "tel:+251947758994",
    facebook: "https://facebook.com/real1editor",
    instagram: "https://instagram.com/real1editor",
    tiktok: "https://tiktok.com/@real1editor",
    x: "https://x.com/real1editor",
  },
  heroBadge: {
    title: "Full-Stack + AI & Data",
    subtitle: "Next.js · Supabase · Python · AI/ML",
  },
  metrics: [
    { value: "6+", label: "Featured Projects" },
    { value: "15+", label: "Tech & Frameworks" },
    { value: "5", label: "Languages Fluent" },
    { value: "2027", label: "Graduating Feb 2027 · CE WSU" },
  ],
  languages: [
    {
      name: "Amharic",
      native: "አማርኛ",
      level: "Native Fluency",
      reading: 100,
      writing: 100,
      listening: 100,
      speaking: 100,
      tag: "Mother tongue",
    },
    {
      name: "Siltigna",
      native: "ስልጥኘ",
      level: "Native Fluency",
      reading: 100,
      writing: 100,
      listening: 100,
      speaking: 100,
      tag: "Mother tongue",
    },
    {
      name: "English",
      native: "English",
      level: "Professional",
      reading: 100,
      writing: 100,
      listening: 90,
      speaking: 85,
      tag: "Working proficiency",
    },
    {
      name: "Arabic",
      native: "العربية",
      level: "Literate & Conversational",
      reading: 90,
      writing: 75,
      listening: 60,
      speaking: 55,
      tag: "Reading & comprehension",
    },
    {
      name: "Gurage",
      native: "ጉራጌ",
      level: "Literate & Conversational",
      reading: 55,
      writing: 45,
      listening: 65,
      speaking: 50,
      tag: "Reading & comprehension",
    },
  ],
  whatIBuild: [
    {
      title: "Full-Stack Web Development",
      description:
        "End-to-end web applications with modern frameworks, clean APIs, responsive UIs, and production-ready deployment on Vercel and cloud platforms.",
    },
    {
      title: "AI-Powered Platforms",
      description:
        "Integrating machine learning models, LLM APIs, and intelligent automation into web products using Python, TensorFlow, and OpenAI tooling.",
    },
    {
      title: "E-Commerce & SaaS Platforms",
      description:
        "Scalable product platforms featuring secure payment integration, inventory management, real-time tracking, and role-based dashboards.",
    },
  ],
  courseFocus: [
    {
      title: "Software Systems",
      description:
        "Data structures, algorithms, and object-oriented design applied to real products with clean, maintainable architecture.",
    },
    {
      title: "AI & Machine Learning",
      description:
        "Applied deep learning, NLP, and intelligent systems using TensorFlow, scikit-learn, and LLM APIs — bridging engineering with AI.",
    },
    {
      title: "Data Engineering & Analysis",
      description:
        "Applied machine learning, signal/data processing, and Python-driven analytics with NumPy, Pandas, Matplotlib, and Seaborn.",
    },
  ],
  seoPages: [
    {
      title: "Full-Stack Developer Ethiopia",
      description:
        "A dedicated landing page for people searching for a full-stack developer, web developer, or React engineer in Ethiopia.",
      href: "/full-stack-developer-ethiopia",
    },
    {
      title: "Ethiopian Web & Mobile Developer",
      description:
        "A focused page about my web and mobile development work, responsive sites, and app projects for clients and teams.",
      href: "/ethiopian-web-developer",
    },
    {
      title: "ECE Graduate Developer",
      description:
        "A page centered on engineering-driven development, AI/ML integration, and applied machine learning across real products.",
      href: "/ece-student-developer",
    },
  ],
  skills: {
    primary: [
      { name: "Next.js", slug: "nextdotjs", level: 95 },
      { name: "React", slug: "react", level: 92 },
      { name: "TypeScript", slug: "typescript", level: 88 },
      { name: "Tailwind CSS", slug: "tailwindcss", level: 94 },
      { name: "JavaScript", slug: "javascript", level: 92 },
      { name: "Supabase", slug: "supabase", level: 85 },
      { name: "Node.js", slug: "nodedotjs", level: 82 },
      { name: "Python", slug: "python", level: 86 },
    ],
    ai: [
      { name: "TensorFlow", slug: "tensorflow", level: 74 },
      { name: "scikit-learn", slug: "scikitlearn", level: 76 },
      { name: "OpenAI API", slug: "openai", icon: "/icons/openai.svg", level: 78 },
      { name: "LangChain", slug: "langchain", level: 70 },
      { name: "Hugging Face", slug: "huggingface", level: 68 },
    ],
    data: [
      { name: "NumPy", slug: "numpy", level: 84 },
      { name: "Pandas", slug: "pandas", level: 84 },
      { name: "Matplotlib", slug: "matplotlib", icon: "/icons/matplotlib.svg", level: 80 },
      { name: "Seaborn", slug: "seaborn", icon: "/icons/seaborn.svg", level: 78 },
    ],
    locked: [
      { name: "PostgreSQL", slug: "postgresql", level: 80 },
      { name: "MongoDB", slug: "mongodb", level: 76 },
      { name: "Prisma", slug: "prisma", level: 78 },
      { name: "Docker", slug: "docker", level: 70 },
      { name: "Expo", slug: "expo", level: 78 },
      { name: "Framer Motion", slug: "framer", level: 84 },
      { name: "Mapbox", slug: "mapbox", level: 72 },
      { name: "Recharts", slug: "recharts", icon: "/icons/recharts.svg", level: 80 },
    ],
  },
  tools: [
    { name: "Git", slug: "git" },
    { name: "GitHub", slug: "github" },
    { name: "Vercel", slug: "vercel" },
    { name: "VS Code", slug: "visualstudiocode", icon: "/icons/visualstudiocode.svg" },
    { name: "Node.js", slug: "nodedotjs" },
    { name: "Postman", slug: "postman" },
    { name: "Expo Go", slug: "expo" },
    { name: "Jupyter", slug: "jupyter" },
  ],
  experience: [
    {
      title: "Freelance Full-Stack Developer",
      company: "Self-employed",
      period: "2024 — Present",
      description:
        "Delivering web and mobile solutions for clients across e-commerce, tourism, and SaaS. Owned product requirements, architecture, and launch end-to-end.",
    },
    {
      title: "Engineering & Data Projects",
      company: "Wolaita Sodo University",
      period: "2023 — Present",
      description:
        "Built student-focused apps and data analysis tooling with Python (NumPy, Pandas) and applied engineering coursework to real systems.",
    },
  ],
  education: [
    {
      title: "Wolaita Sodo University",
      degree: "BSc in Electrical & Computer Engineering (Computer Stream)",
      period: "2022 — February 2027",
      description:
        "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University. Focus on software systems, AI/ML, and applied data engineering. Active in coding clubs and hackathons.",
      status: "completed",
    },
    {
      title: "Preparatory School",
      degree: "Higher Education Entrance Certificate",
      period: "2019 — 2022",
      description:
        "Ethiopian Higher Education Entrance Certificate with focus on natural science and mathematics.",
      status: "completed",
    },
    {
      title: "Primary School",
      degree: "Primary School Certificate",
      period: "2011 — 2019",
      description: "Completed primary education with distinction.",
      status: "completed",
    },
  ],
  certifications: [
    {
      title: "Data Analytics with Python",
      issuer: "freeCodeCamp",
      date: "2024",
      imageUrl: "/certs/data-analytics.png",
      link: "#",
    },
    {
      title: "Responsive Web Design",
      issuer: "freeCodeCamp",
      date: "2023",
      imageUrl: "/certs/responsive-web.png",
      link: "#",
    },
    {
      title: "JavaScript Algorithms",
      issuer: "freeCodeCamp",
      date: "2023",
      imageUrl: "/certs/js-algorithms.png",
      link: "#",
    },
    {
      title: "Cybersecurity Fundamentals",
      issuer: "Cisco Networking Academy",
      date: "2024",
      imageUrl: "/certs/cybersecurity.png",
      link: "#",
    },
  ],
  projects: [
    {
      title: "NuroTewedede Platform",
      description:
        "A full-featured e-commerce platform with a product catalog, cart and checkout flows, secure payments, and an admin dashboard.",
      category: "web",
      tags: ["Next.js", "React", "Tailwind CSS", "Node.js", "MongoDB"],
      thumb: "/projects/nurotewedede.jpg",
      liveUrl: "#",
      githubUrl: "#",
      role: "Lead Full-Stack Architect",
      highlights: [
        "Cart & checkout lifecycle with dynamic order state management",
        "Role-based admin dashboard with real-time stock notifications",
        "Optimized MongoDB indexing for sub-100ms catalog queries",
      ],
      architecture: [
        "Next.js App Router for server-rendered storefront",
        "MongoDB Aggregation Pipeline for fast product filters",
        "RESTful API routes with JWT session security",
      ],
    },
    {
      title: "Merkato",
      description:
        "A modern e-commerce app inspired by open-air marketplaces, featuring smart search, vendor storefronts, and real-time order tracking.",
      category: "web",
      tags: ["React", "Node.js", "Express", "PostgreSQL"],
      thumb: "/projects/merkato.jpg",
      liveUrl: "#",
      githubUrl: "#",
      role: "Full-Stack Engineer",
      highlights: [
        "Vendor storefront partitioning and product inventory sync",
        "Real-time order tracking using WebSocket updates",
        "Optimized PostgreSQL schema with ACID transaction guarantees",
      ],
      architecture: [
        "React frontend paired with Node.js/Express backend",
        "PostgreSQL database with connection pooling",
        "State management with React context and custom hooks",
      ],
    },
    {
      title: "Visit Wolaita",
      description:
        "A tourism website showcasing the culture, destinations, and experiences of Wolaita, with interactive guides and photo galleries.",
      category: "web",
      tags: ["Next.js", "TypeScript", "Tailwind CSS", "Mapbox"],
      thumb: "/projects/visit-wolaita.jpg",
      liveUrl: "#",
      githubUrl: "#",
      role: "Frontend & Geospatial Developer",
      highlights: [
        "Interactive Mapbox geospatial overlays of regional attractions",
        "Dynamic photo gallery with responsive WebP image optimization",
        "Cultural heritage timeline and curated tour packages",
      ],
      architecture: [
        "Next.js & TypeScript for strict type safety",
        "Mapbox GL JS with custom geoJSON markers",
        "Tailwind CSS responsive layout optimized for mobile travelers",
      ],
    },
    {
      title: "Real1Editor",
      description:
        "My personal freelancer website presenting services, selected work, and client testimonials through a fast, SEO-friendly experience.",
      category: "web",
      tags: ["Next.js", "Framer Motion", "Tailwind CSS"],
      thumb: "/projects/real1editor.jpg",
      liveUrl: "https://real1editor.vercel.app",
      githubUrl: "https://github.com/real1editor",
      role: "Solo Developer & Designer",
      highlights: [
        "Custom branding, typography, and dark-earth aesthetic",
        "95+ Google Lighthouse scores across Performance and SEO",
        "Modular client-acquisition funnel with direct communication hooks",
      ],
      architecture: [
        "Next.js 16 App Router on Vercel Edge",
        "Framer Motion 12 hardware-accelerated animations",
        "Semantic HTML5 and JSON-LD schema integration",
      ],
    },
    {
      title: "CampusConnect",
      description:
        "A student companion app for course schedules, campus announcements, and study groups, built with offline-first sync.",
      category: "mobile",
      tags: ["React Native", "Expo", "Supabase"],
      thumb: "/projects/campusconnect.jpg",
      liveUrl: "#",
      githubUrl: "#",
      role: "Mobile App Developer",
      highlights: [
        "Offline-first local cache with instant background synchronization",
        "Push notifications for class cancellations and campus notices",
        "Student study group discovery with location-aware recommendations",
      ],
      architecture: [
        "React Native with Expo framework",
        "Supabase PostgreSQL with Row Level Security (RLS)",
        "AsyncStorage for resilient offline persistence",
      ],
    },
    {
      title: "InsightBoard",
      description:
        "An analytics dashboard that turns raw business data into clean visual reports, with role-based access and exportable summaries.",
      category: "data",
      tags: ["Next.js", "Recharts", "Prisma", "PostgreSQL", "Python"],
      thumb: "/projects/insightboard.jpg",
      liveUrl: "#",
      githubUrl: "#",
      role: "Data Engineer & Full-Stack Builder",
      highlights: [
        "Python-driven automated data ingestion and aggregation",
        "Interactive visualization charts with drill-down filters",
        "One-click PDF and CSV export generation for executive reports",
      ],
      architecture: [
        "Next.js with Recharts visualization suite",
        "Prisma ORM connecting to PostgreSQL",
        "Python data processing pipeline using NumPy & Pandas",
      ],
    },
  ],
  faq: [
    {
      question: "Who is Abdrezak Shemsedin?",
      answer:
        "Abdrezak Shemsedin is a full-stack developer — Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University — based in Wolaita Sodo, Ethiopia.",
    },
    {
      question: "What tech stack does he use?",
      answer:
        "He works with Next.js, React, TypeScript, Tailwind CSS, JavaScript, Supabase, Python, TensorFlow, scikit-learn, OpenAI API, NumPy, Pandas, PostgreSQL, and Git.",
    },
    {
      question: "Is he available for freelance work?",
      answer:
        "Yes — Abdrezak is currently available for freelance projects and full-time opportunities. You can reach out via the contact section below or email directly.",
    },
    {
      question: "How can I get in touch?",
      answer:
        "You can contact him via email (real1editor@gmail.com), GitHub, LinkedIn, Upwork, or Telegram. All links are available in the contact section.",
    },
    {
      question: "What kind of projects does he build?",
      answer:
        "He builds e-commerce platforms, tourism websites, analytics dashboards, AI-powered tools, and SaaS products — focusing on clean architecture, performance, and real-world impact.",
    },
  ],
};

export default portfolioData;
