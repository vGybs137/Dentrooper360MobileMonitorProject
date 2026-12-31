/** Shared page header: title, badges, definition line, filters and actions. */
export function PageHeader({ title, description, badges, meta, filters, actions }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[17px] font-semibold tracking-tight text-foreground">{title}</h1>
          {badges}
        </div>
        {description ? <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-muted-foreground">{description}</p> : null}
        {meta ? <p className="mt-0.5 text-[11px] text-muted-foreground/80">{meta}</p> : null}
      </div>
      {filters || actions ? (
        <div className="flex flex-wrap items-center gap-2">
          {filters}
          {actions}
        </div>
      ) : null}
    </div>
  );
}