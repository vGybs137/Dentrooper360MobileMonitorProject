import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** Right-hand drill-down panel shared by every monitoring surface. */
export function DetailPanel({ open, onOpenChange, title, description, badge, children, footer, className }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn("flex w-full flex-col gap-0 border-l border-border bg-card p-0 sm:max-w-[440px]", className)}>
        <SheetHeader className="space-y-1 border-b border-border px-5 py-4 text-left">
          <div className="flex items-center gap-2">
            {badge}
            <SheetTitle className="text-[13px] font-semibold tracking-tight text-foreground">{title}</SheetTitle>
          </div>
          {description ? <SheetDescription className="text-[11.5px] leading-relaxed text-muted-foreground">{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="border-t border-border px-5 py-3">{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}

export function DetailSection({ title, action, children, className }) {
  return (
    <section className={cn("mb-5 last:mb-0", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DetailRow({ label, children, mono = false, className }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-border/60 py-1.5 last:border-0", className)}>
      <dt className="text-[11.5px] text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words text-right text-[11.5px] text-foreground", mono && "font-mono text-[11px]")}>{children ?? "—"}</dd>
    </div>
  );
}