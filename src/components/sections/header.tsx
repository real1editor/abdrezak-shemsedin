"use client";

import { useCallback, useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, ChevronRight, Download } from "lucide-react";
import { motion, useScroll, useSpring, AnimatePresence } from "framer-motion";
import IsoLogo from "@/components/iso-logo";
import { usePortfolio } from "@/components/portfolio-context";
import { ThemeToggle } from "./shared";

const PENDING_HASH_KEY = "portfolio:pending-section-hash";
const HEADER_OFFSET = 96;

function releaseBodyScrollLock() {
  if (typeof document === "undefined") return;
  document.body.style.overflow = "";
  document.body.style.position = "";
}

function scrollToSection(hash: string): boolean {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return false;
  const target = document.getElementById(id);
  if (!target) return false;
  const top = Math.max(
    target.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET,
    0,
  );
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({
    top,
    behavior: reduceMotion ? "auto" : "smooth",
  });
  return true;
}

export default function Header() {
  const { data, meta } = usePortfolio();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });

  const isHome = pathname === "/" || pathname === "";

  const closeMobileMenu = useCallback(() => {
    setOpen(false);
    releaseBodyScrollLock();
  }, []);

  const scrollAfterMenuClose = useCallback(
    (hash: string, attempts = 0) => {
      window.requestAnimationFrame(() => {
        if (scrollToSection(hash)) return;
        if (attempts < 10) {
          window.setTimeout(
            () => scrollAfterMenuClose(hash, attempts + 1),
            50,
          );
        }
      });
    },
    [],
  );

  // After routing from a subpage to /#section, scroll once the home page mounts.
  useEffect(() => {
    if (!isHome) return;
    let pending: string | null = null;
    try {
      pending = window.sessionStorage.getItem(PENDING_HASH_KEY);
    } catch {
      pending = null;
    }
    if (!pending || !pending.startsWith("#")) return;
    try {
      window.sessionStorage.removeItem(PENDING_HASH_KEY);
    } catch {
      // sessionStorage may be unavailable; scroll still runs below.
    }
    if (window.location.hash !== pending) {
      window.history.replaceState(null, "", pending);
    }
    const timer = window.setTimeout(() => {
      releaseBodyScrollLock();
      scrollAfterMenuClose(pending as string);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isHome, scrollAfterMenuClose]);

  const handleMobileHashClick = (
    event: MouseEvent<HTMLAnchorElement>,
    hash: string,
  ) => {
    event.preventDefault();
    closeMobileMenu();
    if (isHome) {
      if (window.location.hash !== hash) {
        window.history.pushState(null, "", hash);
      }
      scrollAfterMenuClose(hash);
      return;
    }
    try {
      window.sessionStorage.setItem(PENDING_HASH_KEY, hash);
    } catch {
      // Fall back to a full navigation if sessionStorage is unavailable.
      window.location.assign(`/${hash}`);
      return;
    }
    router.push(`/${hash}`);
  };

  const links = [
    { href: "#about", label: "About" },
    { href: "/experience/insa", label: "INSA" },
    ...(meta.showDomains ? [{ href: "#domains", label: "Domains" }] : []),
    { href: "#focus", label: "Course Focus" },
    { href: "#skills", label: "Skills" },
    { href: "#projects", label: "Projects" },
    { href: "#credentials", label: "Credentials" },
    { href: "#contact", label: "Contact" },
  ];

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-zinc-950/75 backdrop-blur-md">
      <motion.div
        style={{ scaleX: progress }}
        className="absolute inset-x-0 top-0 h-0.5 origin-left bg-gradient-to-r from-emerald-500 via-emerald-300 to-teal-300"
      />
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
        <a
          href="#home"
          className="flex items-center"
          aria-label="AS — Abdrezak Shemsedin, go to home"
        >
          <IsoLogo />
        </a>
        <nav aria-label="Primary navigation" className="hidden items-center gap-4 md:flex">
          {links.map((item) => {
            const className = "text-sm text-zinc-400 transition-colors hover:text-emerald-300";
            return item.href.startsWith("/") ? (
              <Link key={item.href} href={item.href} className={className}>
                {item.label}
              </Link>
            ) : (
              <a key={item.href} href={item.href} className={className}>
                {item.label}
              </a>
            );
          })}
          <Link
            href={data.resumeUrl}
            className="group inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-1.5 text-xs font-medium text-emerald-300 transition-all hover:bg-emerald-400/20 hover:shadow-[0_8px_20px_-8px_rgba(197,168,128,0.6)]"
          >
            <Download className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-y-0.5" />
            Resume
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            aria-label="Toggle menu"
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-zinc-300 md:hidden"
            onClick={() => setOpen((p) => !p)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden border-t border-line md:hidden"
          >
            <div className="mx-auto max-w-5xl px-6 py-4">
              {links.map((item) => {
                const content = (
                  <>
                    <span>{item.label}</span>
                    <ChevronRight className="h-4 w-4 text-zinc-500" />
                  </>
                );
                const className =
                  "flex items-center justify-between py-3 text-sm text-zinc-300 transition-colors hover:text-emerald-300";
                return item.href.startsWith("/") ? (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMobileMenu}
                    className={className}
                  >
                    {content}
                  </Link>
                ) : (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(event) => handleMobileHashClick(event, item.href)}
                    className={className}
                  >
                    {content}
                  </a>
                );
              })}
              <Link
                href={data.resumeUrl}
                onClick={closeMobileMenu}
                className="mt-2 flex items-center justify-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-3 text-sm font-medium text-emerald-300"
              >
                <Download className="h-4 w-4" />
                View Resume
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
