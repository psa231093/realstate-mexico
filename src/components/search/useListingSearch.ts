import { useSearchParams } from "next/navigation";
import { listingSearch } from "@/lib/property-search";

export function useListingSearch() {
  const current = useSearchParams();
  const params = listingSearch(new URLSearchParams(current.toString()));
  function change(updates: Record<string, string | number | null>) {
    const next = listingSearch(new URLSearchParams(window.location.search));
    next.delete("page");
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    window.history.replaceState(null, "", "?" + next.toString());
  }
  return { params, change };
}
