// Normalize URLs emitted by older search forms and saved searches.
export function listingSearch(input: URLSearchParams) {
  const params = new URLSearchParams();
  const aliases: Record<string, string[]> = {
    search: ["search", "q", "location"], status: ["status"], type: ["type", "types"],
    minPrice: ["minPrice", "priceMin"], maxPrice: ["maxPrice", "priceMax"],
    minBedrooms: ["minBedrooms", "bedrooms"], minBathrooms: ["minBathrooms", "bathrooms"],
    maxBedrooms: ["maxBedrooms"], maxBathrooms: ["maxBathrooms"],
    bedroomGroups: ["bedroomGroups"], bathroomGroups: ["bathroomGroups"],
    state: ["state"], municipality: ["municipality"], page: ["page"],
  };
  for (const [key, names] of Object.entries(aliases)) {
    const value = names.map(name => input.get(name)).find(Boolean);
    if (value) params.set(key, value);
  }
  if (!params.has("status")) params.set("status", "VENTA");
  return params;
}

export function roomGroupFilter(column: "bedrooms" | "bathrooms", groups: string) {
  const maximum = column === "bedrooms" ? 5 : 4;
  const numbers = groups.split(",").map(Number);
  if (numbers.some(n => !Number.isInteger(n) || n < 1 || n > maximum)) return null;
  return numbers.map(n => {
    if (n === maximum) return `${column}.gte.${n}`;
    if (column === "bedrooms") return `bedrooms.eq.${n}`;
    return `and(bathrooms.gte.${n},bathrooms.lt.${n + 1})`;
  }).join(",");
}
