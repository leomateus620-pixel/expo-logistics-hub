-- The authorized detail reads a small, presentation-only rendition from the
-- existing private object. Original bytes and storage grants stay with sales.
CREATE OR REPLACE FUNCTION app_private.park_preview_webp(_encoded text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path = '' AS $$
DECLARE
  image bytea;
  size integer;
  chunk_size integer;
BEGIN
  IF length(_encoded) NOT BETWEEN 32 AND 21848 OR _encoded !~ '^[A-Za-z0-9+/]+={0,2}$' THEN RETURN NULL; END IF;
  image := decode(_encoded, 'base64');
  size := octet_length(image);
  IF size NOT BETWEEN 26 AND 16384 OR substring(image FROM 1 FOR 4) <> 'RIFF'::bytea
      OR substring(image FROM 9 FOR 4) <> 'WEBP'::bytea
      OR get_byte(image,4) + 256 * get_byte(image,5) <> size - 8
      OR get_byte(image,6) <> 0 OR get_byte(image,7) <> 0 THEN RETURN NULL; END IF;
  chunk_size := get_byte(image,16) + 256 * get_byte(image,17);
  IF get_byte(image,18) <> 0 OR get_byte(image,19) <> 0 OR 20 + chunk_size + chunk_size % 2 <> size
      THEN RETURN NULL; END IF;
  -- A single 96 px raster chunk. Extra metadata, animations and secondary
  -- chunks (including original filenames, EXIF and XMP) cannot pass through.
  IF substring(image FROM 13 FOR 4) = 'VP8 '::bytea AND size >= 30 AND chunk_size >= 10
      AND substring(image FROM 24 FOR 7) = decode('9d012a60006000','hex') THEN RETURN _encoded; END IF;
  IF substring(image FROM 13 FOR 4) = 'VP8L'::bytea AND chunk_size >= 5
      AND substring(image FROM 21 FOR 5) = decode('2f5fc01700','hex') THEN RETURN _encoded; END IF;
  RETURN NULL;
EXCEPTION WHEN data_exception THEN RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION app_private.park_preview_webp(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.public_park_lot(_view text, _lot uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  detail jsonb;
  thumbnail text;
BEGIN
  IF _lot IS NULL THEN RAISE EXCEPTION 'PARK_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  detail := public.public_park_inventory(_view, _lot);
  IF detail->>'availability' = 'SOLD' THEN
    SELECT app_private.park_preview_webp(obj.user_metadata->>'park_preview_webp') INTO thumbnail
    FROM storage.objects obj
    WHERE obj.bucket_id='commercial-sale-logos'
      AND obj.name=(SELECT public.public_park_logo_object(_view,_lot))
      AND obj.metadata->>'mimetype'='image/webp';
  END IF;
  RETURN CASE WHEN thumbnail IS NULL THEN detail ELSE detail || jsonb_build_object('logoWebp',thumbnail) END;
END $$;
REVOKE ALL ON FUNCTION public.public_park_lot(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_lot(text,uuid) TO anon,authenticated;

-- The sharing dialog checks the release without loading any lots or tokens.
CREATE OR REPLACE FUNCTION public.public_park_is_published() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM app_private.park_active_scopes)
$$;
REVOKE ALL ON FUNCTION public.public_park_is_published() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_park_is_published() TO anon,authenticated;
