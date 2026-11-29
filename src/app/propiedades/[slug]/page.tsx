import { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PropertyDetailClient } from "./PropertyDetailClient";

interface Props {
  params: Promise<{ slug: string }>;
}

async function getProperty(slug: string) {
  try {
    const supabase = await createClient();

    const { data: property, error } = await supabase
      .from("Property")
      .select(`
        id,
        slug,
        title,
        description,
        type,
        status,
        price,
        bedrooms,
        bathrooms,
        parkingSpaces,
        areaTotal,
        areaCovered,
        yearBuilt,
        street,
        exteriorNumber,
        interiorNumber,
        colonia,
        municipality,
        state,
        postalCode,
        latitude,
        longitude,
        amenities,
        mainImageUrl,
        featured,
        views,
        ListingContact(contactName, contactEmail, contactPhone, preferredContact, availableShowingTimes),
        createdAt,
        PropertyImage (
          id,
          url,
          alt,
          order
        ),
        Profile:PublicProfile!Property_ownerId_fkey (id, name, avatarUrl, sellerType)
      `)
      .eq("slug", slug)
      .eq("active", true)
      .eq("moderated", false)
      .single();

    if (error || !property) {
      console.error("Error fetching property:", error);
      return null;
    }

    // Increment view count
    await supabase
      .from("Property")
      .update({ views: (property.views || 0) + 1 })
      .eq("id", property.id);

    return property;
  } catch (error) {
    console.error("Error fetching property:", error);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const property = await getProperty(slug);

  if (!property) {
    return {
      title: "Propiedad no encontrada",
    };
  }

  const address = `${property.colonia}, ${property.municipality}, ${property.state}`;

  return {
    title: property.title,
    description: property.description?.slice(0, 160) || `${property.title} en ${address}`,
    openGraph: {
      title: property.title,
      description: property.description?.slice(0, 160),
      images: [property.mainImageUrl || property.PropertyImage?.[0]?.url],
    },
  };
}

export default async function PropertyDetailPage({ params }: Props) {
  const { slug } = await params;
  const property = await getProperty(slug);

  if (!property) {
    notFound();
  }

  // Transform data for client component
  const contact = Array.isArray(property.ListingContact) ? property.ListingContact[0] : property.ListingContact;
  const propertyData = {
    id: property.id,
    slug: property.slug,
    title: property.title,
    description: property.description,
    type: property.type,
    status: property.status,
    price: Number(property.price),
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms ? Number(property.bathrooms) : undefined,
    parkingSpaces: property.parkingSpaces,
    areaTotal: property.areaTotal ? Number(property.areaTotal) : undefined,
    areaCovered: property.areaCovered ? Number(property.areaCovered) : undefined,
    yearBuilt: property.yearBuilt,
    address: `${property.colonia}, ${property.municipality}, ${property.state}`,
    colonia: property.colonia,
    municipality: property.municipality,
    state: property.state,
    postalCode: property.postalCode,
    latitude: property.latitude ? Number(property.latitude) : undefined,
    longitude: property.longitude ? Number(property.longitude) : undefined,
    amenities: Array.isArray(property.amenities) ? property.amenities : property.amenities?.items ?? [],
    mainImageUrl: property.mainImageUrl,
    images: property.PropertyImage?.sort((a: any, b: any) => a.order - b.order).map((img: any) => img.url) || [],
    preferredContact: contact?.preferredContact,
    availableShowingTimes: contact?.availableShowingTimes,
    featured: property.featured,
    owner: (() => {
      const profile = Array.isArray(property.Profile) ? property.Profile[0] : property.Profile;
      if (!profile) return undefined;
      return {
        id: profile.id,
        name: contact?.contactName || profile.name,
        phone: contact?.contactPhone,
        email: contact?.contactEmail,
        avatarUrl: profile.avatarUrl,
        sellerType: profile.sellerType,
      };
    })(),
  };

  return <PropertyDetailClient property={propertyData} />;
}
