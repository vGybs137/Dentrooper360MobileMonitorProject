import { Building2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const ALL = "__all__";

/** Clinic scope filter. An empty `clinics` list disables the control. */
export function ClinicFilter({ value, onChange, clinics = [], className }) {
  return (
    <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : next)} disabled={clinics.length === 0}>
      <SelectTrigger className={cn("h-7 w-[190px] gap-1.5 border-border bg-card px-2 text-[11.5px] focus:ring-1", className)}>
        <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <SelectValue placeholder="All clinics" />
      </SelectTrigger>
      <SelectContent align="end" className="max-h-[280px]">
        <SelectItem value={ALL} className="text-[12px]">
          All clinics
        </SelectItem>
        {clinics.map((clinic) => (
          <SelectItem key={clinic.id} value={clinic.id} className="text-[12px]">
            {clinic.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}