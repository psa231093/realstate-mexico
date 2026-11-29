ALTER TABLE public."Property" ADD COLUMN moderated boolean NOT NULL DEFAULT false;
DROP POLICY "Anyone can view active properties" ON public."Property";
CREATE POLICY "Anyone can view active properties" ON public."Property" FOR SELECT USING (active AND NOT moderated);

-- Enforce admin-only promotion and moderation for every write path.
CREATE FUNCTION public.guard_listing_promotion() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.featured OR NEW.moderated THEN RAISE insufficient_privilege; END IF;
    ELSIF NEW.featured IS DISTINCT FROM OLD.featured OR NEW.moderated IS DISTINCT FROM OLD.moderated
          OR (OLD.moderated AND NEW.active AND NOT OLD.active) THEN
      RAISE insufficient_privilege;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_listing_promotion BEFORE INSERT OR UPDATE ON public."Property"
FOR EACH ROW EXECUTE FUNCTION public.guard_listing_promotion();

-- Keep the normal seller flow and direct database writes within the same gallery limit.
CREATE FUNCTION public.guard_gallery_size() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."propertyId" = OLD."propertyId" THEN RETURN NEW; END IF;
  PERFORM id FROM public."Property" WHERE id = NEW."propertyId" FOR UPDATE;
  IF (SELECT count(*) FROM public."PropertyImage" WHERE "propertyId" = NEW."propertyId") >= 12 THEN
    RAISE EXCEPTION 'A listing can have at most 12 images' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_gallery_size BEFORE INSERT OR UPDATE OF "propertyId" ON public."PropertyImage"
FOR EACH ROW EXECUTE FUNCTION public.guard_gallery_size();

GRANT UPDATE ON public."ListingContact" TO authenticated;
CREATE POLICY "Owners can update listing contacts" ON public."ListingContact" FOR UPDATE TO authenticated
USING (EXISTS (SELECT FROM public."Property" p WHERE p.id = "propertyId" AND p."ownerId" = auth.uid()::text))
WITH CHECK (EXISTS (SELECT FROM public."Property" p WHERE p.id = "propertyId" AND p."ownerId" = auth.uid()::text));

CREATE FUNCTION public.edit_listing(listing_id text, listing jsonb, photos text[]) RETURNS public."Property"
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  input public."Property" := jsonb_populate_record(NULL::public."Property", listing);
  saved public."Property";
BEGIN
  IF cardinality(photos) NOT BETWEEN 1 AND 12 OR photos IS NULL OR NOT (input."mainImageUrl" = ANY(photos)) OR input."mainImageUrl" IS NULL THEN
    RAISE EXCEPTION 'Invalid gallery' USING ERRCODE = '22023';
  END IF;
  UPDATE public."Property" SET
    title = input.title, description = input.description, type = input.type, status = input.status,
    price = input.price, bedrooms = input.bedrooms, bathrooms = input.bathrooms,
    "parkingSpaces" = input."parkingSpaces", "areaTotal" = input."areaTotal", "yearBuilt" = input."yearBuilt",
    street = input.street, "exteriorNumber" = input."exteriorNumber", "interiorNumber" = input."interiorNumber",
    colonia = input.colonia, municipality = input.municipality, state = input.state, "postalCode" = input."postalCode",
    amenities = input.amenities, "mainImageUrl" = input."mainImageUrl", "updatedAt" = now()
  WHERE id = listing_id AND "ownerId" = auth.uid()::text AND "deletedAt" IS NULL
  RETURNING * INTO saved;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  INSERT INTO public."ListingContact" ("propertyId", "contactName", "contactEmail", "contactPhone", "preferredContact", "availableShowingTimes")
  VALUES (saved.id, listing->>'contactName', listing->>'contactEmail', listing->>'contactPhone',
          listing->>'preferredContact', listing->>'availableShowingTimes')
  ON CONFLICT ("propertyId") DO UPDATE SET "contactName" = excluded."contactName", "contactEmail" = excluded."contactEmail",
    "contactPhone" = excluded."contactPhone", "preferredContact" = excluded."preferredContact",
    "availableShowingTimes" = excluded."availableShowingTimes";
  DELETE FROM public."PropertyImage" WHERE "propertyId" = saved.id;
  INSERT INTO public."PropertyImage" ("propertyId", url, alt, "order")
  SELECT saved.id, url, saved.title || ' - Imagen ' || position, position - 1
  FROM unnest(photos) WITH ORDINALITY AS gallery(url, position);
  RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.edit_listing(text,jsonb,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_listing(text,jsonb,text[]) TO authenticated;

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN RETURN; END IF;
  INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('property-images','property-images',true,600000,ARRAY['image/webp']),
           ('avatars','avatars',true,120000,ARRAY['image/webp'])
    ON CONFLICT (id) DO UPDATE SET file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  EXECUTE $function$
    CREATE FUNCTION public.has_image_capacity(bucket text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
    DECLARE owner_id text := auth.uid()::text;
    BEGIN
      IF owner_id IS NULL OR bucket NOT IN ('property-images','avatars') THEN RETURN false; END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended(bucket || '/' || owner_id, 0));
      RETURN (SELECT count(*) FROM storage.objects o
        WHERE o.bucket_id = bucket AND o.name LIKE owner_id || '/%') <
        CASE WHEN bucket = 'avatars' THEN 3 ELSE 120 END;
    END;
    $body$
  $function$;
  REVOKE ALL ON FUNCTION public.has_image_capacity(text) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.has_image_capacity(text) TO authenticated;
  EXECUTE $function$
    CREATE FUNCTION public.property_photo_is_unused(object_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $body$
      SELECT NOT EXISTS (SELECT FROM public."PropertyImage"
        WHERE starts_with(reverse(url), reverse('/storage/v1/object/public/property-images/' || object_name)))
      AND NOT EXISTS (SELECT FROM public."Property"
        WHERE starts_with(reverse("mainImageUrl"), reverse('/storage/v1/object/public/property-images/' || object_name)))
    $body$
  $function$;
  REVOKE ALL ON FUNCTION public.property_photo_is_unused(text) FROM PUBLIC, anon;
  GRANT EXECUTE ON FUNCTION public.property_photo_is_unused(text) TO authenticated;
  CREATE POLICY "Urbanify preserve referenced property photos" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
    USING (bucket_id <> 'property-images' OR public.property_photo_is_unused(name));
  CREATE POLICY "Urbanify restrict image writes to owner folders" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
    USING (bucket_id NOT IN ('property-images','avatars') OR (storage.foldername(name))[1] = auth.uid()::text OR
      (bucket_id = 'property-images' AND current_setting('request.method', true) = 'GET'))
    WITH CHECK (bucket_id NOT IN ('property-images','avatars') OR
      ((storage.foldername(name))[1] = auth.uid()::text AND name LIKE '%.webp'));
  CREATE POLICY "Urbanify authenticated images" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id IN ('property-images','avatars') AND (storage.foldername(name))[1] = auth.uid()::text);
  CREATE POLICY "Urbanify image quota" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
    WITH CHECK (bucket_id NOT IN ('property-images','avatars') OR public.has_image_capacity(bucket_id));
  CREATE POLICY "Urbanify manage own images" ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id IN ('property-images','avatars') AND (storage.foldername(name))[1] = auth.uid()::text);
  CREATE POLICY "Urbanify read own images" ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id IN ('property-images','avatars') AND (storage.foldername(name))[1] = auth.uid()::text);
END
$$;
