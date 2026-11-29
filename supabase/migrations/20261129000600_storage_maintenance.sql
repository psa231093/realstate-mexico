-- Only the maintenance worker can inspect project-wide storage or claim files.
CREATE TABLE public.storage_cleanup_claims (
  bucket_id text NOT NULL,
  object_name text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket_id, object_name)
);
ALTER TABLE public.storage_cleanup_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storage_cleanup_claims FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.managed_image_path(url text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT substring(split_part(split_part(url, '?', 1), '#', 1)
    FROM '/storage/v1/object/public/((?:property-images|avatars)/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp)$')
$$;

CREATE INDEX property_main_image_path ON public."Property" (public.managed_image_path("mainImageUrl"));
CREATE INDEX property_gallery_image_path ON public."PropertyImage" (public.managed_image_path(url));
CREATE INDEX profile_avatar_image_path ON public."Profile" (public.managed_image_path("avatarUrl"));

CREATE FUNCTION public.managed_image_is_referenced(image_path text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public."Property" WHERE public.managed_image_path("mainImageUrl") = image_path)
      OR EXISTS (SELECT FROM public."PropertyImage" WHERE public.managed_image_path(url) = image_path)
      OR EXISTS (SELECT FROM public."Profile" WHERE public.managed_image_path("avatarUrl") = image_path)
$$;
REVOKE ALL ON FUNCTION public.managed_image_is_referenced(text) FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN; END IF;
  EXECUTE $function$
    CREATE FUNCTION public.guard_managed_image_reference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
    DECLARE image_path text := public.managed_image_path(to_jsonb(NEW)->>TG_ARGV[0]);
    BEGIN
      IF image_path IS NULL THEN RETURN NEW; END IF;
      IF TG_OP = 'UPDATE' AND (to_jsonb(OLD)->>TG_ARGV[0]) IS NOT DISTINCT FROM (to_jsonb(NEW)->>TG_ARGV[0]) THEN
        RETURN NEW;
      END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended(image_path, 9));
      IF EXISTS (
        SELECT FROM public.storage_cleanup_claims c
        WHERE c.bucket_id = split_part(image_path, '/', 1)
          AND c.object_name = substring(image_path FROM position('/' IN image_path) + 1)
      ) OR NOT EXISTS (
        SELECT FROM storage.objects o WHERE o.bucket_id = split_part(image_path, '/', 1)
          AND o.name = substring(image_path FROM position('/' IN image_path) + 1)
      ) THEN
        RAISE EXCEPTION 'Image is unavailable; upload it again' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $body$
  $function$;
  REVOKE ALL ON FUNCTION public.guard_managed_image_reference() FROM PUBLIC, anon, authenticated;
  CREATE TRIGGER guard_listing_cover BEFORE INSERT OR UPDATE OF "mainImageUrl" ON public."Property"
    FOR EACH ROW EXECUTE FUNCTION public.guard_managed_image_reference('mainImageUrl');
  CREATE TRIGGER guard_gallery_image BEFORE INSERT OR UPDATE OF url ON public."PropertyImage"
    FOR EACH ROW EXECUTE FUNCTION public.guard_managed_image_reference('url');
  CREATE TRIGGER guard_profile_avatar BEFORE INSERT OR UPDATE OF "avatarUrl" ON public."Profile"
    FOR EACH ROW EXECUTE FUNCTION public.guard_managed_image_reference('avatarUrl');

  EXECUTE $function$
    CREATE FUNCTION public.storage_usage_report() RETURNS TABLE (
      bucket_id text, object_count bigint, stored_bytes bigint, unknown_size_count bigint
    ) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $body$
      SELECT b.id, count(o.name),
        coalesce(sum(CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,18}$' THEN (o.metadata->>'size')::bigint END), 0)::bigint,
        count(o.name) FILTER (WHERE (o.metadata->>'size' ~ '^[0-9]{1,18}$') IS NOT TRUE)
      FROM storage.buckets b LEFT JOIN storage.objects o ON o.bucket_id = b.id
      GROUP BY b.id ORDER BY b.id
    $body$
  $function$;
  EXECUTE $function$
    CREATE FUNCTION public.claim_orphaned_uploads(dry_run boolean DEFAULT true) RETURNS TABLE (
      bucket_id text, object_name text
    ) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
    DECLARE candidate record;
    BEGIN
      IF dry_run IS NOT FALSE THEN
        RETURN QUERY SELECT o.bucket_id, o.name FROM storage.objects o
        WHERE o.bucket_id IN ('property-images','avatars')
          AND o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
          AND greatest(o.created_at, o.updated_at) < now() - interval '7 days'
          AND NOT public.managed_image_is_referenced(o.bucket_id || '/' || o.name)
        ORDER BY o.created_at, o.bucket_id, o.name LIMIT 200;
        RETURN;
      END IF;

      DELETE FROM public.storage_cleanup_claims c WHERE NOT EXISTS (
        SELECT FROM storage.objects o WHERE o.bucket_id = c.bucket_id AND o.name = c.object_name
      );
      FOR candidate IN
        SELECT o.bucket_id, o.name, o.bucket_id || '/' || o.name AS image_path
        FROM storage.objects o LEFT JOIN public.storage_cleanup_claims c
          ON c.bucket_id = o.bucket_id AND c.object_name = o.name
        WHERE o.bucket_id IN ('property-images','avatars')
          AND o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
          AND greatest(o.created_at, o.updated_at) < now() - interval '7 days'
          AND NOT public.managed_image_is_referenced(o.bucket_id || '/' || o.name)
        ORDER BY c.claimed_at NULLS FIRST, o.created_at, o.bucket_id, o.name LIMIT 200
      LOOP
        -- Uploads saved concurrently either commit the reference first or observe the claim.
        IF pg_try_advisory_xact_lock(hashtextextended(candidate.image_path, 9))
          AND NOT public.managed_image_is_referenced(candidate.image_path) THEN
          INSERT INTO public.storage_cleanup_claims AS c (bucket_id, object_name)
            VALUES (candidate.bucket_id, candidate.name) ON CONFLICT ON CONSTRAINT storage_cleanup_claims_pkey
            DO UPDATE SET claimed_at = now();
          bucket_id := candidate.bucket_id;
          object_name := candidate.name;
          RETURN NEXT;
        END IF;
      END LOOP;
    END;
    $body$
  $function$;
  REVOKE ALL ON FUNCTION public.storage_usage_report(), public.claim_orphaned_uploads(boolean) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.storage_usage_report(), public.claim_orphaned_uploads(boolean) TO service_role;
END
$$;
