import { cn } from "@/lib/utils";

export function SettingsSection({ title, description, children, actions, className }) {
  return (
    <section className={cn("rounded-md border border-border bg-card", className)}>
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-foreground">{title}</h2>
          {description ? <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </header>
      <div className="divide-y divide-border/60">{children}</div>
    </section>
  );
}

export function SettingsRow({ label, description, children, className }) {
  return (
    <div className={cn("flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-foreground">{label}</p>
        {description ? <p className="mt-0.5 max-w-md text-[11px] leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}