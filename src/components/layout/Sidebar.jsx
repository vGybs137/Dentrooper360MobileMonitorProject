import { Link } from "@tanstack/react-router";
import { Activity, X } from "lucide-react";
import { NAV_GROUPS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const linkClass =
  "group flex h-7 items-center gap-2 rounded px-2 text-[12px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
const activeClass = "bg-sidebar-accent text-sidebar-accent-foreground";

export function SidebarNav({ onNavigate }) {
  return (
    <nav className="flex-1 overflow-y-auto px-2 pb-3" aria-label="Main navigation">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-4 last:mb-0">
          <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground/80">{group.label}</p>
          <ul className="space-y-px">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    activeOptions={{ exact: item.to === "/" }}
                    className={linkClass}
                    activeProps={{ className: cn(linkClass, activeClass) }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function SidebarBrand({ onClose }) {
  return (
    <div className="flex h-12 items-center gap-2 border-b border-sidebar-border px-3">
      <span className="flex h-6 w-6 items-center justify-center rounded bg-primary text-[11px] font-bold text-primary-foreground">D</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-semibold leading-tight tracking-tight text-foreground">Dentrooper 360</span>
        <span className="block text-[10px] leading-tight text-muted-foreground">Operations console</span>
      </span>
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function SidebarFooter() {
  return (
    <div className="border-t border-sidebar-border px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <Activity className="h-3 w-3" aria-hidden="true" />
        <span>Phase 0 · Foundation</span>
      </div>
      <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground/70">Internal tool · simulated telemetry</p>
    </div>
  );
}

export function Sidebar({ className }) {
  return (
    <aside className={cn("fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-sidebar-border bg-sidebar md:flex", className)}>
      <SidebarBrand />
      <SidebarNav />
      <SidebarFooter />
    </aside>
  );
}