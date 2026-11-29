ALTER TABLE public."Property" ADD COLUMN "deletedAt" timestamptz,
  ADD CONSTRAINT deleted_listing_is_inactive CHECK ("deletedAt" IS NULL OR NOT active);

CREATE TABLE public."ListingContact" (
  "propertyId" text PRIMARY KEY REFERENCES public."Property"(id) ON DELETE CASCADE,
  "contactName" text, "contactEmail" text, "contactPhone" text, "availableShowingTimes" text,
  "preferredContact" text CHECK ("preferredContact" IN ('phone','email','whatsapp'))
);
ALTER TABLE public."ListingContact" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."ListingContact" FROM PUBLIC, anon, authenticated;
-- Anonymous embeds yield no contact rows. Only authenticated users have a read policy.
GRANT SELECT ON public."ListingContact" TO anon, authenticated;
GRANT INSERT ON public."ListingContact" TO authenticated;

CREATE FUNCTION public.has_verified_email() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.has_verified_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_verified_email() TO authenticated;
CREATE POLICY "Owners can save listing contacts" ON public."ListingContact" FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT FROM public."Property" p WHERE p.id = "propertyId" AND p."ownerId" = auth.uid()::text));
CREATE POLICY "Read listing contact after verified inquiry" ON public."ListingContact" FOR SELECT TO authenticated
USING (EXISTS (
  SELECT FROM public."Property" p WHERE p.id = "ListingContact"."propertyId"
  AND (p."ownerId" = auth.uid()::text OR (p.active AND p."deletedAt" IS NULL AND public.has_verified_email() AND EXISTS (
    SELECT FROM public."Conversation" c JOIN public."Message" m ON m."conversationId" = c.id
    WHERE c."propertyId" = p.id AND c."sellerId" = p."ownerId" AND c."buyerId" = auth.uid()::text
      AND m."senderId" = c."buyerId"
  )))
));
-- Keep the identity of a conversation and its messages stable after creation.
REVOKE UPDATE ON public."Conversation", public."Message" FROM authenticated;
GRANT UPDATE ("lastMessageAt","lastMessageText","updatedAt") ON public."Conversation" TO authenticated;
GRANT UPDATE ("readAt") ON public."Message" TO authenticated;

-- Listing and gallery commit together. A stable draft ID makes a lost response retryable.
CREATE FUNCTION public.publish_listing(listing jsonb, photos text[], draft_id uuid)
RETURNS public."Property" LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  input public."Property" := jsonb_populate_record(NULL::public."Property", listing);
  saved public."Property";
BEGIN
  INSERT INTO public."Property" (
    id, slug, title, description, type, status, price, bedrooms, bathrooms, "parkingSpaces",
    "areaTotal", "areaCovered", "yearBuilt", street, "exteriorNumber", "interiorNumber", colonia,
    municipality, state, "postalCode", latitude, longitude, amenities, "mainImageUrl",
    "publishedAt", "ownerId"
  ) VALUES (
    draft_id::text, input.slug, input.title, input.description, input.type, input.status, input.price,
    input.bedrooms, input.bathrooms, input."parkingSpaces", input."areaTotal", input."areaCovered",
    input."yearBuilt", input.street, input."exteriorNumber", input."interiorNumber", input.colonia,
    input.municipality, input.state, input."postalCode", input.latitude, input.longitude,
    input.amenities, input."mainImageUrl", now(), auth.uid()::text
  ) ON CONFLICT (id) DO NOTHING RETURNING * INTO saved;
  IF NOT FOUND THEN
    SELECT * INTO STRICT saved FROM public."Property"
      WHERE id = draft_id::text AND "ownerId" = auth.uid()::text;
    RETURN saved;
  END IF;
  INSERT INTO public."ListingContact" ("propertyId", "contactName", "contactEmail", "contactPhone", "preferredContact", "availableShowingTimes")
    VALUES (saved.id, listing->>'contactName', listing->>'contactEmail', listing->>'contactPhone',
      listing->>'preferredContact', listing->>'availableShowingTimes');
  INSERT INTO public."PropertyImage" ("propertyId", url, alt, "order")
    SELECT saved.id, url, saved.title || ' - Imagen ' || position, position - 1
      FROM unnest(photos) WITH ORDINALITY AS gallery(url, position);
  RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.publish_listing(jsonb,text[],uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_listing(jsonb,text[],uuid) TO authenticated;
