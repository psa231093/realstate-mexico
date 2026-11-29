import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PropertyListingProvider } from "@/contexts/PropertyListingContext";
import { PropertyListingWizard } from "@/components/venta/PropertyListingWizard";

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: listing, error } = await supabase.from("Property")
    .select("*, PropertyImage(url, order), ListingContact(*)")
    .eq("id", id)
    .eq("ownerId", user.id)
    .is("deletedAt", null)
    .maybeSingle();
  if (error) throw error;
  if (!listing) notFound();

  const { PropertyImage: gallery, ListingContact: contacts } = listing;
  const contact = Array.isArray(contacts) ? contacts[0] : contacts;
  const urls: string[] = [...(gallery ?? [])].sort((a, b) => a.order - b.order).map(image => image.url);
  if (!urls.length && listing.mainImageUrl) urls.push(listing.mainImageUrl);
  return (
    <PropertyListingProvider listingId={id} initialData={{
      street: listing.street, exteriorNumber: listing.exteriorNumber, interiorNumber: listing.interiorNumber,
      colonia: listing.colonia, municipality: listing.municipality, state: listing.state, postalCode: listing.postalCode,
      type: listing.type, status: listing.status, price: listing.price, bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms, area: listing.areaTotal, yearBuilt: listing.yearBuilt,
      parkingSpaces: listing.parkingSpaces, description: listing.description, amenities: listing.amenities,
      photos: urls.map(url => ({ url, isUploaded: true })),
      mainPhotoIndex: Math.max(0, urls.indexOf(listing.mainImageUrl)),
      contactName: contact?.contactName, contactEmail: contact?.contactEmail, contactPhone: contact?.contactPhone,
      preferredContact: contact?.preferredContact, availableShowingTimes: contact?.availableShowingTimes,
    }}>
      <PropertyListingWizard />
    </PropertyListingProvider>
  );
}
