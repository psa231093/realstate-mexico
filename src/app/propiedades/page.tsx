"use client";

import { PropertyCard } from "@/components/property/PropertyCard";
import { PropertyCardCompact } from "@/components/property/PropertyCardCompact";
import { PropertyMap } from "@/components/map/PropertyMap";
import { FiltersSidebar } from "@/components/search/FiltersSidebar";
import { PropertySearchBar } from "@/components/search/PropertySearchBar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LayoutGrid, Map as MapIcon, SlidersHorizontal, X, Loader2, Bookmark, Check } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect, Suspense } from "react";
import { useListingSearch } from "@/components/search/useListingSearch";

interface Property {
  id: string;
  slug: string;
  title: string;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  area?: number;
  imageUrl: string;
  images?: string[];
  address: string;
  status: string;
  badge?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  yearBuilt?: number;
  parkingSpaces?: number;
  floors?: number;
  amenities?: string[];
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

function PropiedadesPageContent() {
  const { user, signInWithGoogle } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"map" | "grid">("map");
  const [hoveredPropertyId, setHoveredPropertyId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Save search state
  const [showSaveSearchDialog, setShowSaveSearchDialog] = useState(false);
  const [saveSearchName, setSaveSearchName] = useState("");
  const [isSavingSearch, setIsSavingSearch] = useState(false);
  const [searchSaved, setSearchSaved] = useState(false);

  const { params, change } = useListingSearch();
  const queryString = params.toString();
  const page = Number(params.get("page") || 1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Handle saving search
  const handleSaveSearch = async () => {
    if (!user) {
      signInWithGoogle(window.location.pathname + window.location.search);
      return;
    }

    if (!saveSearchName.trim()) return;

    setIsSavingSearch(true);
    try {
      const criteria = Object.fromEntries(params);
      delete criteria.page;

      const response = await fetch("/api/saved-searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: saveSearchName.trim(),
          criteria,
        }),
      });

      if (response.ok) {
        setSearchSaved(true);
        setTimeout(() => {
          setShowSaveSearchDialog(false);
          setSaveSearchName("");
          setSearchSaved(false);
        }, 1500);
      } else {
        const data = await response.json();
        alert(data.error || "Error al guardar la busqueda");
      }
    } catch (error) {
      console.error("Error saving search:", error);
      alert("Error al guardar la busqueda");
    } finally {
      setIsSavingSearch(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(false);
    async function fetchProperties() {
      try {
        const response = await fetch(`/api/properties?${queryString}`, { signal: controller.signal });
        if (!response.ok) {
          throw new Error("Failed to fetch properties");
        }

        const data = await response.json();

        if (controller.signal.aborted) return;
        setPagination(data.pagination);
        const mappedProperties: Property[] = data.properties.map((p: any) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          price: Number(p.price),
          bedrooms: p.bedrooms || undefined,
          bathrooms: p.bathrooms ? Number(p.bathrooms) : undefined,
          area: p.areaTotal ? Number(p.areaTotal) : undefined,
          imageUrl: p.mainImageUrl || p.PropertyImage?.[0]?.url || "https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=800",
          images: p.PropertyImage?.sort((a: any, b: any) => a.order - b.order).map((img: any) => img.url) || [],
          address: `${p.colonia}, ${p.municipality}, ${p.state}`,
          status: p.status,
          badge: p.featured ? "Destacada" : undefined,
          latitude: p.latitude ? Number(p.latitude) : undefined,
          longitude: p.longitude ? Number(p.longitude) : undefined,
          description: p.description || undefined,
          yearBuilt: p.yearBuilt || undefined,
          parkingSpaces: p.parkingSpaces || undefined,
          amenities: Array.isArray(p.amenities) ? p.amenities : p.amenities?.items,
          contactName: p.Profile?.name || undefined,
        }));
        setProperties(mappedProperties);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    const timer = setTimeout(fetchProperties, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [queryString, attempt]);

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col bg-background">
      {/* Search Bar */}
      <PropertySearchBar />

      {/* Secondary Bar with View Toggle and Results Count */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            {isLoading || error ? "…" : pagination.total} propiedades encontradas
          </span>
          <Button
              variant="outline"
              size="sm"
              className="gap-1.5 hidden sm:flex"
              onClick={() => setShowSaveSearchDialog(true)}
            >
              <Bookmark className="h-4 w-4" />
              Guardar busqueda
          </Button>
        </div>

        <div className="flex items-center gap-3">
          {/* View Toggle */}
          <div className="flex items-center gap-1 border border-border rounded-md p-1">
            <Button
              variant={viewMode === "map" ? "secondary" : "ghost"}
              size="sm"
              className="gap-1 h-8"
              onClick={() => setViewMode("map")}
            >
              <MapIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Mapa</span>
            </Button>
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              className="gap-1 h-8"
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="hidden sm:inline">Grid</span>
            </Button>
          </div>

          {/* Filters Button (Mobile) */}
          <Button
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Filtros</span>
          </Button>
        </div>
      </div>

      {/* Main Content */}
      {isLoading && <p role="status" className="p-3">Cargando propiedades…</p>}
      {error && <div role="alert" className="p-4">No se pudieron cargar las propiedades.
        <Button onClick={() => setAttempt(n => n + 1)}>Reintentar</Button>
      </div>}
      {viewMode === "map" ? (
        // Map View
        <div className="flex-1 flex overflow-hidden">
          {/* Map Section */}
          <div className="flex-1 relative">
            <PropertyMap
              properties={isLoading || error ? [] : properties}
              onPropertyHover={setHoveredPropertyId}
              hoveredPropertyId={hoveredPropertyId}
            />
          </div>

          {/* Properties Sidebar */}
          <div className="w-[400px] bg-muted/50 border-l border-border flex flex-col overflow-hidden">
            {/* Sidebar Header */}
            <div className="p-4 bg-card border-b border-border">
              <p className="text-sm font-medium text-foreground">
                {properties.length} resultados
              </p>
            </div>

            {/* Property List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {isLoading || error ? null : properties.length > 0 ? (
                properties.map((property) => (
                  <PropertyCardCompact
                    key={property.id}
                    {...property}
                    isHovered={hoveredPropertyId === property.id}
                    onMouseEnter={() => setHoveredPropertyId(property.id)}
                    onMouseLeave={() => setHoveredPropertyId(null)}
                  />
                ))
              ) : (
                <div className="text-center py-12">
                  <p className="text-muted-foreground mb-2">No se encontraron propiedades</p>
                  <p className="text-sm text-muted-foreground/70">
                    Intenta ajustar tus filtros
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        // Grid View
        <div className="flex-1 overflow-y-auto">
          <div className="container mx-auto px-4 py-6">
            <div className="grid lg:grid-cols-[280px,1fr] gap-6">
              {/* Filters Sidebar (Desktop) */}
              <aside className="hidden lg:block">
                <FiltersSidebar />
              </aside>

              {/* Property Grid */}
              <main>
                {isLoading || error ? null : properties.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {properties.map((property) => (
                      <PropertyCard
                        key={property.id}
                        {...property}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <p className="text-lg text-muted-foreground mb-2">
                      No se encontraron propiedades
                    </p>
                    <p className="text-sm text-muted-foreground/70">
                      Intenta ajustar tus filtros para ver m&aacute;s resultados
                    </p>
                  </div>
                )}

              </main>
            </div>
          </div>
        </div>
      )}

      {!isLoading && !error && pagination.totalPages > 1 && (
        <nav aria-label="Páginas de propiedades" className="flex justify-center items-center gap-3 p-2">
          <Button disabled={page <= 1} onClick={() => change({ page: page - 1 })}>Anterior</Button>
          <span>{page} / {pagination.totalPages}</span>
          <Button disabled={page >= pagination.totalPages} onClick={() => change({ page: page + 1 })}>Siguiente</Button>
        </nav>
      )}

      {/* Filters Drawer */}
      {showFilters && (
        <div className={`fixed inset-0 z-50 ${viewMode === "grid" ? "lg:hidden" : ""}`}>
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setShowFilters(false)}
          />
          <div className="absolute right-0 top-0 bottom-0 w-full max-w-sm bg-card shadow-xl overflow-y-auto">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Filtros</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowFilters(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="p-4">
              <FiltersSidebar />
            </div>
            {/* Apply Button for Drawer */}
            <div className="sticky bottom-0 p-4 bg-card border-t border-border">
              <Button
                className="w-full"
                onClick={() => setShowFilters(false)}
              >
                Ver {properties.length} propiedades
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Save Search Dialog */}
      <Dialog open={showSaveSearchDialog} onOpenChange={setShowSaveSearchDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Guardar busqueda</DialogTitle>
            <DialogDescription>
              Guarda esta busqueda para acceder rapidamente a ella y recibir alertas de nuevas propiedades.
            </DialogDescription>
          </DialogHeader>

          {searchSaved ? (
            <div className="flex flex-col items-center py-6">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-3">
                <Check className="h-6 w-6 text-green-600" />
              </div>
              <p className="text-foreground font-medium">Busqueda guardada</p>
            </div>
          ) : (
            <>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <label htmlFor="search-name" className="text-sm font-medium text-foreground">
                    Nombre de la busqueda
                  </label>
                  <input
                    id="search-name"
                    type="text"
                    placeholder="Ej: Casas en Polanco menos de 5M"
                    value={saveSearchName}
                    onChange={(e) => setSaveSearchName(e.target.value)}
                    className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    autoFocus
                  />
                </div>

              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setShowSaveSearchDialog(false)}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleSaveSearch}
                  disabled={!saveSearchName.trim() || isSavingSearch}
                >
                  {isSavingSearch ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4 mr-2" />
                      Guardar
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PropiedadesPage() {
  return (
    <Suspense fallback={
      <div className="h-[calc(100vh-64px)] flex items-center justify-center bg-background">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Cargando propiedades...</p>
        </div>
      </div>
    }>
      <PropiedadesPageContent />
    </Suspense>
  );
}
