import { SearchHero } from "@/components/search/SearchHero";
import { PropertyCard } from "@/components/property/PropertyCard";
import { BuyAbilitySection } from "@/components/search/BuyAbilitySection";
import { SmartToolsSection } from "@/components/home/SmartToolsSection";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

async function getProperties() {
  try {
    const supabase = await createClient();

    const { data: properties, error } = await supabase
      .from("Property")
      .select(`
        id,
        slug,
        title,
        price,
        bedrooms,
        bathrooms,
        areaTotal,
        mainImageUrl,
        colonia,
        municipality,
        state,
        status,
        featured,
        PropertyImage (
          url
        )
      `)
      .eq("active", true)
      .order("featured", { ascending: false })
      .order("createdAt", { ascending: false })
      .limit(8);

    if (error) {
      console.error("Supabase error:", JSON.stringify(error, null, 2));
      console.error("Error code:", error.code);
      console.error("Error message:", error.message);
      return null;
    }

    if (!properties || properties.length === 0) {
      return [];
    }

    return properties.map((property) => ({
      id: property.id,
      slug: property.slug,
      title: property.title,
      price: Number(property.price),
      bedrooms: property.bedrooms || undefined,
      bathrooms: property.bathrooms ? Number(property.bathrooms) : undefined,
      area: property.areaTotal ? Number(property.areaTotal) : undefined,
      imageUrl: property.mainImageUrl || property.PropertyImage?.[0]?.url || "https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=800",
      address: `${property.colonia}, ${property.municipality}, ${property.state}`,
      status: property.status,
      badge: property.featured ? "Destacada" : undefined,
    }));
  } catch (error) {
    console.error("Error fetching properties:", error);
    return null;
  }
}

export default async function Home() {
  const properties = await getProperties();

  return (
    <main>
      {/* Hero Section */}
      <SearchHero />

      {/* Trending Properties Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-foreground">
                Propiedades en Tendencia en M&eacute;xico
              </h2>
              <p className="text-muted-foreground mt-1">
                Las propiedades m&aacute;s vistas y guardadas recientemente
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" className="rounded-full">
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <Button variant="outline" size="icon" className="rounded-full">
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* Property Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {properties === null && <p>No se pudieron cargar las propiedades.</p>}
            {properties?.length === 0 && <p>Aún no hay propiedades publicadas.</p>}
            {properties?.map((property) => (
              <PropertyCard key={property.id} {...property} />
            ))}
          </div>
        </div>
      </section>

      {/* Smart Tools Section */}
      <SmartToolsSection />

      {/* BuyAbility Section */}
      <BuyAbilitySection />
    </main>
  );
}
