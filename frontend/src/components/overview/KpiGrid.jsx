import { KpiCard } from "@/components/monitoring/KpiCard";

export function KpiGrid({ kpis }) {
  return (
    <section aria-label="Key performance indicators" className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
      {kpis.map((kpi) => (
        <KpiCard key={kpi.id} kpi={kpi} />
      ))}
    </section>
  );
}