import { useMemo, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { LogOut, Sparkles, Gift, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export function Snow({ count = 40, className }: { count?: number; className?: string }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 37.3) % 100,
        size: 2 + ((i * 7) % 5),
        dur: 9 + ((i * 13) % 12),
        delay: -((i * 3.7) % 18),
        drift: ((i % 7) - 3) * 14,
        op: 0.4 + ((i * 11) % 6) / 10,
      })),
    [count],
  );
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: `${f.left}%`, width: f.size, height: f.size, opacity: f.op,
            animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

export function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("twinkle", className)} aria-hidden>
      <path d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src={`${basePath}/logo.svg`} alt="" className="h-9 w-9" />
      <span className={cn("font-display text-xl font-bold tracking-tight", light ? "text-paper" : "text-ink")}>
        Тайный <em className="text-primary">Санта</em>
      </span>
    </span>
  );
}

const nav = [
  { href: "/portal", label: "Желания", icon: Sparkles },
  { href: "/offers", label: "Мои обмены", icon: Gift },
  { href: "/profile", label: "Профиль", icon: UserRound },
];

export function PortalShell({ children, badge }: { children: ReactNode; badge?: number }) {
  const [loc] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-40 bg-ink text-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/portal" data-testid="link-home"><Logo light /></Link>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                data-testid={`link-nav-${n.href.slice(1)}`}
                className={cn(
                  "relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-colors",
                  loc === n.href ? "bg-primary text-primary-foreground" : "text-paper/80 hover:text-paper hover:bg-white/10",
                )}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
                {n.href === "/offers" && !!badge && (
                  <span className="ml-1 rounded-full bg-gold px-1.5 text-xs text-ink">{badge}</span>
                )}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-paper/70 lg:inline">{user?.primaryEmailAddress?.emailAddress}</span>
            <button
              type="button"
              data-testid="button-logout"
              onClick={() => signOut({ redirectUrl: basePath || "/" })}
              className="flex items-center gap-2 rounded-full border border-paper/25 px-3 py-1.5 text-sm hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" /> Выйти
            </button>
          </div>
        </div>
        <div className="ornament-border" />
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-8 md:pb-16">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-card py-2 md:hidden">
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={cn("flex flex-col items-center gap-0.5 px-3 text-xs font-bold", loc === n.href ? "text-primary" : "text-muted-foreground")}
          >
            <n.icon className="h-5 w-5" />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <p className="mb-2 font-mono text-xs uppercase tracking-[0.25em] text-primary">{kicker}</p>
      <h1 className="text-4xl font-bold leading-tight text-ink md:text-5xl">{title}</h1>
      {children && <div className="mt-3 max-w-2xl text-muted-foreground">{children}</div>}
    </div>
  );
}
