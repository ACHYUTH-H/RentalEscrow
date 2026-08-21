"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/Button";
import { initials } from "@/lib/utils";

const TICKER_MESSAGE =
  "ESCROW-PROTECTED PAYMENTS · AI-VERIFIED CONDITION · REAL-TIME STATUS · LOGGED PICKUP & RETURN";

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const navLink = (href: string, label: string) => (
    <Link
      href={href}
      className={`font-mono text-[11px] font-medium uppercase tracking-widest transition-colors ${
        pathname === href
          ? "text-ink-foreground"
          : "text-ink-muted hover:text-ink-foreground"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="sticky top-3 z-40 px-3 sm:px-4">
      <header className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-ink-border bg-ink-bg/95 text-ink-foreground shadow-[0_16px_40px_-20px_rgba(0,0,0,0.6)] backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-5">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-accent-foreground text-xs font-bold">
              RE
            </span>
            <span className="hidden sm:inline">RentalEscrow</span>
          </Link>

          <nav className="hidden items-center gap-6 sm:flex">
            {navLink("/", "Browse")}
            {user ? navLink("/dashboard", "Dashboard") : null}
            {user?.role === "OWNER" ? navLink("/items/new", "List an item") : null}
          </nav>

          <div className="flex items-center gap-3">
            {loading ? null : user ? (
              <>
                <div className="hidden items-center gap-2 sm:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-surface-raised text-[10px] font-semibold text-ink-foreground">
                    {initials(user.name)}
                  </span>
                  <span className="font-mono text-xs text-ink-muted">{user.name}</span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="border-ink-border bg-ink-surface-raised text-ink-foreground hover:bg-ink-border"
                  onClick={() => {
                    logout();
                    router.push("/");
                  }}
                >
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-ink-foreground hover:bg-ink-surface-raised"
                  >
                    Log in
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button size="sm">Sign up</Button>
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="overflow-hidden border-t border-ink-border bg-ink-surface py-1.5">
          <div className="flex w-max animate-marquee whitespace-nowrap font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            {[0, 1].map((copy) => (
              <span key={copy} className="flex shrink-0 items-center">
                {Array.from({ length: 4 }).map((_, index) => (
                  <span key={index} className="flex items-center px-4">
                    <span className="mr-4 h-1 w-1 rounded-full bg-accent" />
                    {TICKER_MESSAGE}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </header>
    </div>
  );
}
