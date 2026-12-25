"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { PUBLIC_SUPPORT_ENABLED } from "@/lib/public-support";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/",            label: "الرئيسية"  },
  { href: "/interviews",    label: "البرامج والحلقات"    },
  { href: "/shorts",        label: "مقاطع"        },
  { href: "/news",          label: "الأخبار"      },
  { href: "/reports", label: "تقارير" },
  { href: "/from-programmes", label: "من برامجنا" },
  { href: "/articles",      label: "المقالات"     },
  { href: "/qadaya-sharia", label: "قضايا شرعية"  },
  { href: "/guests",      label: "الضيوف"   },
  { href: "/about",       label: "من نحن"   },
  { href: "/contact",     label: "تواصل معنا"},
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-border"
      style={{
        background: "var(--site-header)",
        backdropFilter: "blur(12px)",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* Keep client navigation; explicitly reset scroll when already home. */}
          <Link
            href="/"
            aria-label="البلاغ — الصفحة الرئيسية"
            onClick={(event) => {
              setOpen(false);
              if (pathname === "/") {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            className="flex min-h-11 items-center gap-2 px-1 shrink-0 rounded-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
          >
            <Image src="/branding/albaalaagh-gold-20261109.png" alt="البلاغ — albaalaagh.com" width={809} height={786} className="h-14 w-auto" unoptimized />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden xl:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                    active
                      ? "text-gold bg-gold/8 border-b border-gold"
                      : "text-text-muted border-b border-transparent"
                  }`}
                  onMouseEnter={(e) => {
                    if (!active) (e.currentTarget as HTMLElement).style.color = "var(--color-gold-light)";
                  }}
                  onMouseLeave={(e) => {
                    if (!active) (e.currentTarget as HTMLElement).style.color = "var(--color-text-muted)";
                  }}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <ThemeToggle />

          {PUBLIC_SUPPORT_ENABLED && (
            <a
              href="/support"
              className="hidden xl:inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all duration-200"
              style={{
                background: "linear-gradient(135deg, #C9A844, #9A7B28)",
                color: "#111008",
              }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                <path d="M12 21.593c-5.63-5.539-11-10.297-11-14.402C1 3.518 3.318 1 6.25 1c1.862 0 3.505.981 4.75 2.87C12.245 1.981 13.888 1 15.75 1 18.682 1 21 3.518 21 7.191c0 4.105-5.37 8.863-11 14.402z"/>
              </svg>
              ادعم البلاغ
            </a>
          )}

          {/* Mobile hamburger */}
          <button
            className="xl:hidden p-2 rounded-md text-gold"
            onClick={() => setOpen(!open)}
            aria-label="القائمة"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="xl:hidden px-4 pb-4 space-y-1 border-t border-border">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={`block px-4 py-3 rounded-lg text-sm font-medium ${
                  active ? "text-gold bg-gold/8" : "text-text-muted"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {PUBLIC_SUPPORT_ENABLED && (
            <a
              href="/support"
              className="block text-center px-4 py-2 rounded-full text-sm font-bold mt-2"
              style={{
                background: "linear-gradient(135deg, #C9A844, #9A7B28)",
                color: "#111008",
              }}
            >
              ادعم البلاغ
            </a>
          )}
        </div>
      )}
    </header>
  );
}
