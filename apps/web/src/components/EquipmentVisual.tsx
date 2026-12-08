import { Car, Cog, Factory, Package, Tractor, Truck, Zap, type LucideIcon } from "lucide-react";
import type { EquipmentType } from "@fixtrace/shared";
import { cn } from "@/lib/utils";

const ICONS: Record<EquipmentType, LucideIcon> = {
  vehicle: Car,
  truck: Truck,
  generator: Zap,
  heavy_equipment: Tractor,
  industrial: Factory,
  other: Package,
};

/** Branded placeholder "photo" for an equipment type. */
export function EquipmentVisual({ type, className, size = "md" }: { type: EquipmentType; className?: string; size?: "sm" | "md" | "lg" }) {
  const Icon = ICONS[type] ?? Cog;
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-primary-soft via-white to-secondary-soft text-primary-hover",
        size === "sm" && "size-10 rounded-lg",
        size === "md" && "size-14",
        size === "lg" && "h-36 w-full sm:h-40 sm:w-56",
        className,
      )}
      aria-hidden
    >
      <div className="absolute -right-6 -bottom-6 size-24 rounded-full bg-primary/10" />
      <Icon className={cn("relative", size === "sm" ? "size-5" : size === "md" ? "size-7" : "size-16 stroke-[1.25]")} />
    </div>
  );
}
