-- Existing listing URLs remain readable. New writes can only store bounded URL references.
ALTER TABLE public."Property" ADD CONSTRAINT "Property_main_image_is_url"
  CHECK ("mainImageUrl" IS NULL OR (octet_length("mainImageUrl") <= 2048 AND "mainImageUrl" ~ '^https?://')) NOT VALID;
ALTER TABLE public."PropertyImage" ADD CONSTRAINT "PropertyImage_url_is_url"
  CHECK (octet_length(url) <= 2048 AND url ~ '^https?://') NOT VALID;
