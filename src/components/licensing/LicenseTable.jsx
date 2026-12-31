import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { StatusBadge } from "@/components/monitoring/StatusBadge";
import { LICENSE_ELIGIBILITY_LABEL } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/views/licensing";
import { formatDateTime, formatNumber } from "@/lib/format";

const COLUMNS = [
  {
    key: "name",
    header: "Clinic",
    render: (row) => (
      <span className="block min-w-0">
        <span className="block truncate text-[11.5px] text-foreground">{row.name}</span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground">{row.customerId}</span>
      </span>
    ),
    sortValue: (row) => row.name,
  },
  { key: "serviceHostname", header: "Service", render: (row) => <span className="block max-w-[150px] truncate font-mono text-[10.5px] text-muted-foreground">{row.serviceHostname ?? "—"}</span> },
  { key: "productId", header: "Product", render: (row) => <span className="block max-w-[140px] truncate font-mono text-[10.5px] text-muted-foreground">{row.productId}</span> },
  {
    key: "eligibility",
    header: "Eligibility",
    render: (row) => (
      <span className="whitespace-nowrap text-[11px] text-muted-foreground">{LICENSE_ELIGIBILITY_LABEL[row.eligibility] ?? row.eligibility}</span>
    ),
    sortValue: (row) => row.eligibility,
  },
  { key: "failureReason", header: "Reason", render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{failureReasonLabel(row.failureReason) ?? "—"}</span> },
  {
    key: "evaluatedAt",
    header: "Evaluated",
    render: (row) => <span className="tnum whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">{row.evaluatedAt ? formatDateTime(row.evaluatedAt) : "Never"}</span>,
    sortValue: (row) => row.evaluatedAt ?? 0,
  },
  { key: "validations", header: "Evaluations", align: "right", render: (row) => <span className="tnum">{formatNumber(row.validations)}</span> },
  { key: "failures", header: "Failures", align: "right", render: (row) => <span className={row.failures > 0 ? "tnum text-danger" : "tnum"}>{formatNumber(row.failures)}</span> },
  { key: "state", header: "Health", render: (row) => <StatusBadge state={row.state} />, sortValue: (row) => row.state },
];

/** Per-clinic licensing inventory. Read-only: no activation or renewal actions. */
export function LicenseTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  return (
    <ChartCard
      title="Clinic licensing"
      description="Eligibility reported by each Windows synchronization service · select a clinic for its history"
      tooltip="Licensing is read-only here. License secrets and activation credentials are never collected or displayed."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Eligibility" value={filters.eligibility} onChange={(value) => onFilterChange({ eligibility: value })} options={data.facets.eligibility} allLabel="All eligibility" className="w-[190px]" />
        <FilterSelect label="Reason" value={filters.reason} onChange={(value) => onFilterChange({ reason: value })} options={data.facets.reasons} allLabel="Any reason" className="w-[190px]" />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={data.clinics.items}
        getRowId={(row) => row.customerId}
        manual
        total={data.clinics.total}
        pageCount={data.clinics.pageCount}
        page={page}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        searchable
        searchPlaceholder="Search clinics"
        onRowSelect={onSelect}
        emptyTitle="No licensing records"
        emptyDescription="No clinic in this scope has a licensing record."
      />
    </ChartCard>
  );
}