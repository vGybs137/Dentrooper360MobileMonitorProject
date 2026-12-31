import { ChartCard } from "@/components/monitoring/ChartCard";
import { DataTable } from "@/components/monitoring/DataTable";
import { FilterSelect } from "@/components/monitoring/FilterSelect";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { authEventLabel } from "@/lib/monitoring/contracts";
import { failureReasonLabel } from "@/lib/monitoring/auth-events";
import { formatClock, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function OutcomeBadge({ succeeded }) {
  return (
    <span
      className={cn(
        "inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium",
        succeeded ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger",
      )}
    >
      {succeeded ? "Succeeded" : "Failed"}
    </span>
  );
}

const COLUMNS = [
  {
    key: "occurredAt",
    header: "Time",
    render: (row) => (
      <span className="tnum whitespace-nowrap font-mono text-[11px] text-muted-foreground" title={formatDateTime(row.occurredAt)}>
        {formatClock(row.occurredAt)}
      </span>
    ),
    sortValue: (row) => row.occurredAt,
  },
  {
    key: "eventType",
    header: "Event",
    render: (row) => <span className="block max-w-[200px] truncate" title={row.eventType}>{authEventLabel(row.eventType)}</span>,
    sortValue: (row) => authEventLabel(row.eventType),
  },
  { key: "succeeded", header: "Outcome", render: (row) => <OutcomeBadge succeeded={row.succeeded} />, sortable: false },
  {
    key: "accountId",
    header: "Account",
    render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px] text-muted-foreground" title={row.accountId ?? ""}>{row.accountId ?? "—"}</span>,
  },
  {
    key: "deviceId",
    header: "Device",
    render: (row) => <span className="block max-w-[110px] truncate font-mono text-[10.5px] text-muted-foreground" title={row.deviceId ?? ""}>{row.deviceId ?? "—"}</span>,
  },
  {
    key: "failureReason",
    header: "Reason",
    render: (row) => <span className="whitespace-nowrap text-[11px] text-muted-foreground">{failureReasonLabel(row.failureReason)}</span>,
  },
  {
    key: "severity",
    header: "Severity",
    render: (row) => (
      <span className="inline-flex items-center gap-1">
        <SeverityBadge severity={row.displaySeverity} />
        {row.elevated ? <span className="text-[10px] text-warning" title="Escalated because the clinic shows elevated failures">↑</span> : null}
      </span>
    ),
    sortValue: (row) => row.displaySeverity,
  },
];

/** Searchable, filterable, paginated audit explorer. */
export function AuthAuditTable({ data, filters, onFilterChange, sort, onSortChange, page, onPageChange, onSelect, status = "ready" }) {
  const records = data.records;
  const facets = data.facets;

  return (
    <ChartCard
      title="Audit explorer"
      description="Append-only authentication audit records · select a row for the full record"
      tooltip="Every filter and the time range are applied to the audit buffer. Identifiers are synthetic and metadata is a closed allowlist."
      status={status}
      skeletonRows={6}
      bodyClassName="px-4 pb-3 pt-3"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <FilterSelect label="Event type" value={filters.eventType} onChange={(value) => onFilterChange({ eventType: value })} options={facets.eventTypes} allLabel="All events" className="w-[186px]" />
        <FilterSelect
          label="Outcome"
          value={filters.outcome}
          onChange={(value) => onFilterChange({ outcome: value })}
          options={[
            { value: "success", label: "Succeeded" },
            { value: "failure", label: "Failed" },
          ]}
          allLabel="Any outcome"
          className="w-[132px]"
        />
        <FilterSelect label="Category" value={filters.category} onChange={(value) => onFilterChange({ category: value })} options={facets.categories} allLabel="Any category" className="w-[152px]" />
        <FilterSelect
          label="Provider ID"
          value={filters.providerId}
          onChange={(value) => onFilterChange({ providerId: value })}
          options={facets.providers.map((value) => ({ value, label: value }))}
          allLabel="Any provider"
          className="w-[150px]"
        />
        <FilterSelect
          label="Account ID"
          value={filters.accountId}
          onChange={(value) => onFilterChange({ accountId: value })}
          options={facets.accounts.map((value) => ({ value, label: value }))}
          allLabel="Any account"
          className="w-[150px]"
        />
        <FilterSelect
          label="Device ID"
          value={filters.deviceId}
          onChange={(value) => onFilterChange({ deviceId: value })}
          options={facets.devices.map((value) => ({ value, label: value }))}
          allLabel="Any device"
          className="w-[150px]"
        />
        <FilterSelect
          label="Session ID"
          value={filters.sessionId}
          onChange={(value) => onFilterChange({ sessionId: value })}
          options={facets.sessions.map((value) => ({ value, label: value }))}
          allLabel="Any session"
          className="w-[150px]"
        />
      </div>

      <DataTable
        manual
        searchable
        searchPlaceholder="Search records"
        searchValue={filters.search ?? ""}
        onSearchChange={(value) => onFilterChange({ search: value })}
        columns={COLUMNS}
        rows={records.items}
        total={records.total}
        page={page}
        pageCount={records.pageCount}
        pageSize={records.pageSize}
        onPageChange={onPageChange}
        sort={sort}
        onSortChange={onSortChange}
        onRowSelect={onSelect}
        emptyTitle="No audit records"
        emptyDescription="No authentication records match these filters in the selected range."
        footer={
          <span>
            {formatNumber(records.total)} matching of {formatNumber(data.coverage.records)} buffered records
          </span>
        }
      />
    </ChartCard>
  );
}