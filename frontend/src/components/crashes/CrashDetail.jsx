import { Link } from "@tanstack/react-router";
import { DetailPanel, DetailRow, DetailSection } from "@/components/monitoring/DetailPanel";
import { SeverityBadge } from "@/components/monitoring/SeverityBadge";
import { BREADCRUMB_CATEGORY_LABEL, CRASH_CATEGORY_LABEL, SYMBOLICATION_STATUS_LABEL } from "@/lib/monitoring/contracts";
import { formatClock, formatNumber } from "@/lib/format";

export function CrashDetail({ detail, open, onOpenChange }) {
  if (!detail) return null;
  const { group, environment, stack, memory, breadcrumbs, related } = detail;

  return (
    <DetailPanel
      open={open}
      onOpenChange={onOpenChange}
      title={CRASH_CATEGORY_LABEL[group.category] ?? group.category}
      description={`${group.fingerprint} · first seen ${formatClock(group.firstAt)} UTC`}
      badge={<SeverityBadge severity={group.severity} />}
      className="sm:max-w-[560px]"
      footer={
        <div className="flex flex-wrap gap-3 text-[11px]">
          <Link to="/monitoring/mobile-application" className="text-primary hover:underline">
            Mobile stability
          </Link>
          <Link to="/monitoring/crashes" className="text-primary hover:underline">
            All crash groups
          </Link>
        </div>
      }
    >
      <DetailSection title="Crash group">
        <DetailRow label="Fingerprint" mono>
          {group.fingerprint}
        </DetailRow>
        <DetailRow label="Message">{group.message}</DetailRow>
        <DetailRow label="Occurrences" mono>
          {formatNumber(group.occurrences)}
        </DetailRow>
        <DetailRow label="Affected devices" mono>
          {formatNumber(group.deviceCount)}
        </DetailRow>
        <DetailRow label="Versions">{group.appVersions.join(", ")}</DetailRow>
        <DetailRow label="Operating systems">{group.osVersions.join(", ")}</DetailRow>
        <DetailRow label="Device models">{group.deviceModels.join(", ")}</DetailRow>
        <DetailRow label="Symbolication">{SYMBOLICATION_STATUS_LABEL[group.symbolication] ?? group.symbolication}</DetailRow>
        <DetailRow label="Thread" mono>
          {detail.thread ?? "—"}
        </DetailRow>
      </DetailSection>

      <DetailSection title="Environment">
        <DetailRow label="Platform">{environment.platform}</DetailRow>
        <DetailRow label="Application version">{environment.appVersion}</DetailRow>
        <DetailRow label="Build">{environment.build}</DetailRow>
        <DetailRow label="OS version">{environment.osVersion}</DetailRow>
        <DetailRow label="Device model">{environment.deviceModel}</DetailRow>
        <DetailRow label="Device">
          <Link to="/devices/$deviceId" params={{ deviceId: environment.deviceId }} className="text-primary hover:underline">
            {environment.deviceName ?? environment.deviceId}
          </Link>
        </DetailRow>
        <DetailRow label="Release">
          {related.release ? (
            <Link to="/monitoring/releases" search={{ release: related.release.id }} className="text-primary hover:underline">
              {related.release.version} · build {related.release.build}
            </Link>
          ) : (
            "—"
          )}
        </DetailRow>
      </DetailSection>

      <DetailSection title="Stack trace">
        <div className="rounded border border-border bg-muted/30 p-2 font-mono text-[10.5px] leading-relaxed">
          {stack.map((frame, index) => (
            <p key={`${frame.symbol}-${index}`} className={frame.inApp ? "text-foreground" : "text-muted-foreground"}>
              {frame.symbol} <span className="text-muted-foreground">({frame.module} +0x{frame.offset.toString(16)})</span>
            </p>
          ))}
        </div>
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">
          {group.symbolication === "symbolicated"
            ? "Fully symbolicated."
            : "Symbols are incomplete for this group: unresolved frames are shown as addresses, never guessed."}
        </p>
      </DetailSection>

      <DetailSection title="Diagnostic breadcrumbs">
        <div className="space-y-1">
          {breadcrumbs.map((crumb, index) => (
            <div key={`${crumb.name}-${index}`} className="flex items-start justify-between gap-3 border-b border-border/60 pb-1 last:border-0">
              <div className="min-w-0">
                <p className="text-[11.5px] text-foreground">{crumb.name}</p>
                <p className="text-[10.5px] text-muted-foreground">
                  {BREADCRUMB_CATEGORY_LABEL[crumb.category] ?? crumb.category}
                  {crumb.data?.screenKey ? ` · ${crumb.data.screenKey}` : ""}
                  {crumb.data?.outcome ? ` · ${crumb.data.outcome}` : ""}
                </p>
              </div>
              <span className="tnum shrink-0 text-[10.5px] text-muted-foreground">{formatClock(crumb.at)}</span>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">
          Breadcrumbs carry category, screen key, duration, outcome and counts only. No entered text, patient identifier or payload is ever attached.
        </p>
      </DetailSection>

      <DetailSection title="Memory">
        <DetailRow label="Process memory" mono>
          {formatNumber(memory.memoryMb)} MB
        </DetailRow>
        <DetailRow label="Peak memory" mono>
          {formatNumber(memory.peakMb)} MB
        </DetailRow>
        <DetailRow label="P95 peak across reports" mono>
          {formatNumber(memory.peakP95)} MB
        </DetailRow>
        <DetailRow label="Pressure reports" mono>
          {formatNumber(memory.pressureReports)} of {formatNumber(group.occurrences)}
        </DetailRow>
        <DetailRow label="Terminations" mono>
          {formatNumber(memory.terminated)}
        </DetailRow>
      </DetailSection>

      <DetailSection title="Related records">
        <DetailRow label="Network failures">{related.networkFailures.length}</DetailRow>
        <DetailRow label="Synchronization failures">{related.syncFailures.length}</DetailRow>
        <DetailRow label="Related events">
          {related.events.length > 0 ? (
            <Link to="/monitoring/live-events" className="text-primary hover:underline">
              {related.events.length} events
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="Log entries">
          {related.logs.length > 0 ? (
            <Link to="/monitoring/system-logs" search={{ deviceId: environment.deviceId }} className="text-primary hover:underline">
              {related.logs.length} entries
            </Link>
          ) : (
            "None"
          )}
        </DetailRow>
        <DetailRow label="Trace">
          {related.trace ? (
            <Link to="/monitoring/traces" search={{ trace: related.trace.traceId }} className="text-primary hover:underline">
              {related.trace.traceId}
            </Link>
          ) : (
            "Not correlated"
          )}
        </DetailRow>
      </DetailSection>
    </DetailPanel>
  );
}