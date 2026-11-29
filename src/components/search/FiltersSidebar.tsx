"use client";

import { useListingSearch } from "./useListingSearch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { MEXICAN_STATES } from "@/constants/mexican-states";
import { PROPERTY_TYPE_LABELS } from "@/constants/property-types";

export function FiltersSidebar() {
  const { params, change } = useListingSearch();
  const priceMin = params.get("minPrice") || "";
  const priceMax = params.get("maxPrice") || "";
  const selectedBedrooms = params.get("bedroomGroups")?.split(",").map(Number) || [];
  const selectedBathrooms = params.get("bathroomGroups")?.split(",").map(Number) || [];
  const selectedTypes = params.get("type")?.split(",") || [];
  const selectedState = params.get("state") || "";
  const bedroomOptions = [1, 2, 3, 4, 5];
  const bathroomOptions = [1, 2, 3, 4];
  function toggle<T>(current: T[], value: T) {
    return (current.includes(value) ? current.filter(item => item !== value) : [...current, value]).join(",");
  }
  const toggleBedroom = (value: number) => change({ bedroomGroups: toggle(selectedBedrooms, value), minBedrooms: null });
  const toggleBathroom = (value: number) => change({ bathroomGroups: toggle(selectedBathrooms, value), minBathrooms: null });
  const toggleType = (value: string) => change({ type: toggle(selectedTypes, value) });
  const clearAllFilters = () => change({ minPrice: null, maxPrice: null, bedroomGroups: null,
    bathroomGroups: null, minBedrooms: null, minBathrooms: null, type: null, state: null });

  const activeFilterCount =
    (priceMin ? 1 : 0) +
    (priceMax ? 1 : 0) +
    selectedBedrooms.length +
    selectedBathrooms.length +
    selectedTypes.length +
    (selectedState ? 1 : 0);

  return (
    <div className="bg-card rounded-lg border border-border p-6 sticky top-20">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-card-foreground">Filtros</h3>
        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="text-primary hover:text-primary/80"
          >
            Limpiar todo
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="ml-2">
                {activeFilterCount}
              </Badge>
            )}
          </Button>
        )}
      </div>

      <div className="space-y-6">
        {/* Price Range */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Rango de Precio
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Mínimo"
              value={priceMin}
              onChange={(e) => change({ minPrice: e.target.value })}
              className="text-sm"
            />
            <Input
              type="number"
              placeholder="Máximo"
              value={priceMax}
              onChange={(e) => change({ maxPrice: e.target.value })}
              className="text-sm"
            />
          </div>
        </div>

        {/* Bedrooms */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Recámaras
          </label>
          <div className="flex flex-wrap gap-2">
            {bedroomOptions.map((num) => (
              <Button
                key={num}
                variant={selectedBedrooms.includes(num) ? "default" : "outline"}
                size="sm"
                onClick={() => toggleBedroom(num)}
                className="min-w-[60px]"
              >
                {num === 5 ? "5+" : num}
              </Button>
            ))}
          </div>
        </div>

        {/* Bathrooms */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Baños
          </label>
          <div className="flex flex-wrap gap-2">
            {bathroomOptions.map((num) => (
              <Button
                key={num}
                variant={selectedBathrooms.includes(num) ? "default" : "outline"}
                size="sm"
                onClick={() => toggleBathroom(num)}
                className="min-w-[60px]"
              >
                {num === 4 ? "4+" : num}
              </Button>
            ))}
          </div>
        </div>

        {/* Property Type */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Tipo de Propiedad
          </label>
          <div className="space-y-2">
            {Object.entries(PROPERTY_TYPE_LABELS).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 cursor-pointer hover:bg-accent p-2 rounded"
              >
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(key)}
                  onChange={() => toggleType(key)}
                  className="w-4 h-4 text-primary rounded border-input focus:ring-primary"
                />
                <span className="text-sm text-card-foreground">{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* State */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Estado
          </label>
          <select
            value={selectedState}
            onChange={(e) => {
              change({ state: e.target.value });
            }}
            className="w-full px-3 py-2 border border-input bg-background text-foreground rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">Todos los estados</option>
            {MEXICAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </div>

        {/* Apply Filters Button (Mobile) */}
        <Button className="w-full md:hidden">
          Aplicar Filtros
        </Button>
      </div>
    </div>
  );
}
