import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

/** Cross-module navigation. Only identifiers that exist on both sides are linked. */
export function InvestigationLinks({ links = [], title = "Investigate" }) {
  if (links.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{title}</h3>
      <div className="flex flex-wrap gap-1.5">
        {links.map((link) => (
          <Link
            key={`${link.to}-${link.label}`}
            to={link.to}
            params={link.params}
            search={link.search}
            className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 py-1 text-[11px] text-foreground transition-colors hover:bg-accent"
          >
            {link.label}
            <ArrowUpRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </div>
  );
}