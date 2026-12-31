import { Link } from "@tanstack/react-router";
import { ArrowLeft, Construction } from "lucide-react";

/**
 * Consistent placeholder for modules delivered in later phases. Navigation is
 * final in Phase 0, so every module is routable and states its intent.
 */
export function ModulePlaceholder({ title, description, planned = [], phase = "Phase 1" }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[17px] font-semibold tracking-tight text-foreground">{title}</h1>
          <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">{phase}</span>
        </div>
        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{description}</p>
      </div>

      <div className="rounded-md border border-dashed border-border bg-card px-5 py-8">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <Construction className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-[12.5px] font-medium text-foreground">Module not implemented in Phase 0</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            The route, navigation and data contracts exist. This surface is scheduled for a later phase, once the foundation is approved.
          </p>
        </div>

        {planned.length > 0 ? (
          <div className="mx-auto mt-5 max-w-md">
            <p className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">Planned capabilities</p>
            <ul className="space-y-1">
              {planned.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6 flex justify-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded border border-border px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-accent"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Back to overview
          </Link>
        </div>
      </div>
    </div>
  );
}