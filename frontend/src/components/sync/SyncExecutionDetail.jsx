import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SyncStatusBadge } from "@/components/sync/SyncStatusBadge";
import { SYNC_DIRECTION_DESCRIPTION, SYNC_DIRECTION_LABEL, entityLabel } from "@/lib/monitoring/contracts";
import { customerName, serviceName } from "@/lib/monitoring/lookup";
import { formatClock, formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function Rows({ entries }) {
  return (
    <dl>
      {entries.map(([label, value, mono]) => (
        <DetailRow key={label} label={label} mono={mono}>
          {value}
        </DetailRow>
      ))}
    </dl>
  );
}

/** Full synchronization run drill-down, including per-entity results. */
export function SyncExecutionDetail({ execution, clinics, services, related = [], events = [], onClose, onSelectExecution }) {
  if (!execution) return null;

  return (
    <DetailPanel
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={execution.syncRunId ?? execution.id}
      description={`${SYNC_DIRECTION_LABEL[execution.direction] ?? execution.direction} · ${SYNC_DIRECTION_DESCRIPTION[execution.direction] ?? ""}`}
      badge={<SyncStatusBadge status={execution.status} />}
      className="sm:max-w-[520px]"
    >
      <DetailSection title="Run">
        <Rows
          entries={[
            ["Sync run ID", execution.syncRunId ?? execution.id, true],
            ["Batch IDs", (execution.batchIds ?? []).join(", ") || "—", true],
            ["Clinic", customerName(clinics, execution.customerId)],
            ["Tenant code", execution.tenantCode ?? "—", true],
            ["Source component", "Windows synchronization service", false],
            ["Service instance", serviceName(services, execution.serviceInstanceId), true],
            ["Direction", SYNC_DIRECTION_LABEL[execution.direction] ?? execution.direction],
            ["Status", execution.status],
          ]}
        />
        {execution.customerId ? (
          <Link
            to="/clinics/$customerId"
            params={{ customerId: execution.customerId }}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
          >
            Open clinic dashboard
          </Link>
        ) : null}
      </DetailSection>

      <DetailSection title="Timing">
        <Rows
          entries={[
            ["Started", `${formatDateTime(execution.startedAt)} ${formatClock(execution.startedAt)} UTC`, true],
            ["Completed", execution.completedAt ? `${formatDateTime(execution.completedAt)} ${formatClock(execution.completedAt)} UTC` : "in progress", true],
            ["Duration", formatDuration(execution.durationMs)],
            ["Correlation ID", execution.correlationId ?? "—", true],
          ]}
        />
      </DetailSection>

      <DetailSection title="Record counts">
        <Rows
          entries={[
            ["Total records", formatNumber(execution.recordCount)],
            ["Created", formatNumber(execution.createdCount)],
            ["Updated", formatNumber(execution.updatedCount)],
            ["Deleted", formatNumber(execution.deletedCount)],
            ["Failed", formatNumber(execution.failedCount)],
            ["Conflicts", formatNumber(execution.conflictCount)],
          ]}
        />
      </DetailSection>

      {execution.entityResults?.length > 0 ? (
        <DetailSection title="Per-entity results (extension)">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-[0.05em] text-muted-foreground">
                  <th className="py-1 pr-2 font-medium">Entity</th>
                  <th className="py-1 pr-2 text-right font-medium">Created</th>
                  <th className="py-1 pr-2 text-right font-medium">Updated</th>
                  <th className="py-1 pr-2 text-right font-medium">Deleted</th>
                  <th className="py-1 text-right font-medium">Failed</th>
                </tr>
              </thead>
              <tbody>
                {execution.entityResults.map((result, index) => (
                  <tr key={`${result.entityType}-${index}`} className="border-b border-border/60 last:border-0">
                    <td className="py-1 pr-2 text-[11.5px]">{entityLabel(result.entityType)}</td>
                    <td className="tnum py-1 pr-2 text-right text-[11.5px]">{formatNumber(result.created)}</td>
                    <td className="tnum py-1 pr-2 text-right text-[11.5px]">{formatNumber(result.updated)}</td>
                    <td className="tnum py-1 pr-2 text-right text-[11.5px]">{formatNumber(result.deleted)}</td>
                    <td className={cn("tnum py-1 text-right text-[11.5px]", result.failed > 0 && "text-danger")}>{formatNumber(result.failed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DetailSection>
      ) : null}

      <DetailSection title="Errors and retries">
        <Rows
          entries={[
            ["Error code", execution.errorCode ?? "—", true],
            ["Error message", execution.errorMessage ?? "—"],
            ["Retry count", formatNumber(execution.retryCount)],
            ["Retry policy", execution.retryCount > 0 ? "Handled by the Windows service" : "Not required"],
          ]}
        />
      </DetailSection>

      {events.length > 0 ? (
        <DetailSection title="Related events">
          <ul className="space-y-1">
            {events.map((event) => (
              <li key={event.id} className="rounded border border-border/60 px-2 py-1.5">
                <p className="truncate text-[11.5px] text-foreground">{event.message}</p>
                <p className="truncate font-mono text-[10px] text-muted-foreground">
                  {formatClock(event.timestamp)} · {event.eventType} · {event.correlationId ?? "—"}
                </p>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}

      {related.length > 0 ? (
        <DetailSection title="Related executions">
          <ul className="space-y-1">
            {related.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectExecution?.(item)}
                  className="flex w-full items-center justify-between gap-3 rounded border border-border/60 px-2 py-1.5 text-left transition-colors hover:bg-accent/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-[10.5px] text-foreground">{item.syncRunId ?? item.id}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{formatClock(item.startedAt)} · {item.direction}</span>
                  </span>
                  <SyncStatusBadge status={item.status} />
                </button>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}

      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        Status, tenant code, run ID, timestamps and record counts are reported by the Windows service. Direction, batch IDs, per-entity results and
        retries are modelled telemetry extensions pending instrumentation. Payload contents are never recorded.
      </p>
    </DetailPanel>
  );
}