import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { masterSiteData, siteUrl } from "@/data/site";
import AmbientSpotlight from "@/components/ambient-spotlight";
import PortfolioAiTwin from "@/components/PortfolioAiTwin";
import { TelegramWebAppProvider } from "@/components/telegram/TelegramWebAppProvider";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/geist-sans.woff2",
  variable: "--font-geist-sans",
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "sans-serif",
  ],
});

const geistMono = localFont({
  src: "./fonts/geist-mono.woff2",
  variable: "--font-geist-mono",
  display: "swap",
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Menlo",
    "Monaco",
    "Consolas",
    "monospace",
  ],
});

const personName = "Abdrezak Shemsedin Hakimo";
const shortName = "Abdrezak Shemsedin";
const titleDefault = `${shortName} - ECE, AI & Full-Stack Developer`;
const titleTemplate = `%s | ${shortName}`;
const description =
  "Abdrezak Shemsedin Hakimo - Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University, INSA Cyber Talent graduate, full-stack developer.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: titleDefault,
    template: titleTemplate,
  },
  description,
  keywords: [
    "Abdrezak Shemsedin Hakimo",
    "Abdrezak Shemsedin",
    "Abdurazak Shemsedin",
    "real1editor",
    "Electrical and Computer Engineering",
    "ECE",
    "Wolaita Sodo University",
    "INSA Cyber Talent",
    "INSA Cyber Talent Graduate",
    "Full-Stack Developer",
    "AI Systems Engineer",
    "Ethiopia",
    "Next.js",
    "TypeScript",
    "Python",
  ],
  authors: [{ name: personName, url: siteUrl }],
  creator: personName,
  publisher: personName,
  applicationName: `${shortName} Portfolio`,
  generator: "Next.js",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: titleDefault,
    description,
    url: siteUrl,
    siteName: shortName,
    type: "profile",
    locale: "en_US",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: `${shortName} - Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University, INSA Cyber Talent Graduate`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: titleDefault,
    description,
    images: ["/opengraph-image"],
    creator: "@real1editor",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#12100e",
  colorScheme: "dark light",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${siteUrl}/#person`,
        name: "Abdrezak Shemsedin Hakimo",
        givenName: "Abdrezak",
        alternateName: ["Abdrezak Shemsedin", "Abdrezak"],
        jobTitle:
          "Electrical & Computer Engineering (Computer Stream) — Graduating in February 2027, Wolaita Sodo University · INSA Cyber Talent Graduate",
        url: "https://abdrezak-shemsedin.vercel.app",
        image: masterSiteData.profilePhoto,
        description,
        alumniOf: {
          "@type": "CollegeOrUniversity",
          name: "Wolaita Sodo University",
        },
        address: {
          "@type": "PostalAddress",
          addressLocality: "Wolaita Sodo",
          addressCountry: "ET",
        },
        sameAs: [
          "https://github.com/real1editor",
          "https://www.linkedin.com/in/abdrezak-shemsedin",
          "https://www.credly.com/users/abdrezak-shemsedin",
          "https://real1editor.vercel.app",
          "https://t.me/ashakimo",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: shortName,
        description,
        inLanguage: "en",
        author: { "@id": `${siteUrl}/#person` },
        creator: { "@id": `${siteUrl}/#person` },
        publisher: { "@id": `${siteUrl}/#person` },
        about: { "@id": `${siteUrl}/#person` },
      },
    ],
  };

  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/icon.svg" />
        <meta name="color-scheme" content="dark light" />
        <script
          suppressHydrationWarning
          type={typeof document === "undefined" ? "text/javascript" : "text/plain"}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme")||"dark";document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();`,
          }}
        />
        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <PortfolioAiTwin />
        <Script
          id="telegram-web-app-sdk"
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="afterInteractive"
        />
        <AmbientSpotlight />
        <TelegramWebAppProvider>{children}</TelegramWebAppProvider>
      </body>
    </html>
  );
}
