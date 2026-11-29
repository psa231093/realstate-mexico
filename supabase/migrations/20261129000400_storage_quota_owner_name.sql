-- Supabase Storage includes its own owner_id column. Keep the quota subject unambiguous.
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN; END IF;
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.has_image_capacity(bucket text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
    DECLARE account_id text := auth.uid()::text;
    BEGIN
      IF account_id IS NULL OR bucket NOT IN ('property-images','avatars') THEN RETURN false; END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended(bucket || '/' || account_id, 0));
      RETURN (SELECT count(*) FROM storage.objects o
        WHERE o.bucket_id = bucket AND o.name LIKE account_id || '/%') <
        CASE WHEN bucket = 'avatars' THEN 3 ELSE 120 END;
    END;
    $body$
  $function$;
END
$$;
