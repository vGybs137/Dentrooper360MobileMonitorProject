import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { OUTBOX_STATUS_LABEL, entityLabel } from "@/lib/monitoring/contracts";
import { customerName } from "@/lib/monitoring/lookup";
import { formatAge, formatClock, formatDateTime } from "@/lib/format";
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

/**
 * Outbox record drill-down. The two outboxes expose different columns, and the
 * panel never adds a status the source model does not support.
 */
export function OutboxRowDetail({ selection, clinics, now, onClose }) {
  if (!selection) return null;
  const { kind, row } = selection;
  const remote = kind === "remote";

  return (
    <DetailPanel
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={remote ? "Remote outbox record" : "Core outbox record"}
      description={remote ? "Remote mobile database outbox" : "Core database outbox"}
      badge={
        <span
          className={cn(
            "inline-flex rounded border px-1.5 py-0.5 text-[10.5px] font-medium",
            row.status === "completed"
              ? "border-success/30 bg-success/10 text-success"
              : row.status === "error"
                ? "border-danger/30 bg-danger/10 text-danger"
                : row.status === "conflict"
                  ? "border-violet/30 bg-violet/10 text-violet"
                  : row.status === "processing"
                    ? "border-info/30 bg-info/10 text-info"
                    : "border-warning/30 bg-warning/10 text-warning",
          )}
        >
          {OUTBOX_STATUS_LABEL[row.status] ?? row.status}
        </span>
      }
    >
      <DetailSection title="Record">
        {remote ? (
          <Rows
            entries={[
              ["Id", row.id, true],
              ["CustomerId", row.customerId, true],
              ["EntityType", entityLabel(row.entityType), false],
              ["EntityId", row.entityId, true],
              ["Operation", row.operation],
              ["Status", OUTBOX_STATUS_LABEL[row.status] ?? row.status],
              ["BatchId", row.batchId, true],
            ]}
          />
        ) : (
          <Rows
            entries={[
              ["OutboxId", row.outboxId, true],
              ["CustomerId", row.customerId, true],
              ["TableName", entityLabel(row.tableName), false],
              ["Operation", row.operation],
              ["CoreId", row.coreId, true],
              ["MobileId", row.mobileId, true],
              ["Status", OUTBOX_STATUS_LABEL[row.status] ?? row.status],
              ["BatchId", row.batchId, true],
            ]}
          />
        )}
      </DetailSection>

      <DetailSection title="Timeline">
        <Rows
          entries={[
            ["CreatedAt", `${formatDateTime(row.createdAt)} ${formatClock(row.createdAt)} UTC`, true],
            ...(remote
              ? [["ProcessedAt", row.processedAt ? `${formatDateTime(row.processedAt)} ${formatClock(row.processedAt)} UTC` : "—", true]]
              : [
                  ["ClaimedAt", row.claimedAt ? `${formatDateTime(row.claimedAt)} ${formatClock(row.claimedAt)} UTC` : "—", true],
                  ["CompletedAt", row.completedAt ? `${formatDateTime(row.completedAt)} ${formatClock(row.completedAt)} UTC` : "—", true],
                ]),
            ["Age", formatAge(now - row.createdAt)],
          ]}
        />
      </DetailSection>

      {remote ? (
        <DetailSection title="Error">
          <Rows
            entries={[
              ["ErrorCode", row.errorCode ?? "—", true],
              ["ErrorMessage", row.errorMessage ?? "—"],
            ]}
          />
        </DetailSection>
      ) : (
        <DetailSection title="Error">
          <Rows entries={[["ErrorMessage", row.errorMessage ?? "No error recorded"]]} />
        </DetailSection>
      )}

      <DetailSection title="Clinic">
        <Rows entries={[["Clinic", customerName(clinics, row.customerId)]]} />
        <Link
          to="/clinics/$customerId"
          params={{ customerId: row.customerId }}
          className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
        >
          Open clinic dashboard
        </Link>
      </DetailSection>

      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        {remote
          ? "The remote outbox supports pending, processing, completed, conflict and error."
          : "The Core outbox supports pending, processing and completed only. A rejected record stays pending with an error message rather than being assigned an unsupported status."}{" "}
        Only aggregate counts and sanitized identifiers are recorded; synchronization payloads are never exposed.
      </p>
    </DetailPanel>
  );
}