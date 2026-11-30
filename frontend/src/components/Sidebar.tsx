"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";

// Each nav item stays dependency-free; the small glyphs help scanning without
// making the interface look like a generic admin template.
const LINKS: Record<Role, { href: string; label: string; icon: string }[]> = {
  ADMIN: [
    { href: "/dashboard", label: "Control room", icon: "⌂" },
    { href: "/claims", label: "Claims workspace", icon: "◫" },
    { href: "/policies", label: "Policy evidence", icon: "◈" },
    { href: "/admin", label: "AI evaluation", icon: "↗" },
  ],
  REVIEWER: [
    { href: "/dashboard", label: "Control room", icon: "⌂" },
    { href: "/queue", label: "Review queue", icon: "◎" },
    { href: "/claims", label: "Claims workspace", icon: "◫" },
    { href: "/policies", label: "Policy evidence", icon: "◈" },
  ],
  EMPLOYER: [
    { href: "/my-claims", label: "My claims", icon: "◫" },
    { href: "/submit", label: "Submit claim", icon: "+" },
  ],
};

export function Sidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  if (!user) return null;

  const onLogout = () => {
    logout();
    router.replace("/login");
  };

  return (
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden><span /><span /><span /></span><span>ClaimBeacon <em>AI</em></span></div>
      <nav>
        {LINKS[user.role].map((l) => {
          const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <Link key={l.href} href={l.href} className={active ? "active" : ""}>
              <span aria-hidden>{l.icon}</span>
              {l.label}
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-foot">
        <button className="secondary" onClick={onLogout}>
          ↪ Log out
        </button>
      </div>
    </aside>
  );
}
