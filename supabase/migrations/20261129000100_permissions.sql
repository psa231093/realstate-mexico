-- Applies to the original Urbanify schema without replacing any tables.
REVOKE ALL ON TABLE public."Profile", public."Property", public."PropertyImage",
  public."Favorite", public."SavedSearch", public."Inquiry", public."Conversation",
  public."Message" FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public."Property", public."PropertyImage" TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public."Property", public."PropertyImage" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."Favorite", public."SavedSearch" TO authenticated;
GRANT INSERT ON public."Inquiry" TO anon, authenticated;
GRANT SELECT ON public."Inquiry" TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public."Conversation", public."Message" TO authenticated;

-- Only the table owner reads through this projection. Explicit columns are its public contract.
CREATE VIEW public."PublicProfile" AS
  SELECT id, name, "avatarUrl", "sellerType" FROM public."Profile";
REVOKE ALL ON public."PublicProfile" FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public."PublicProfile" TO anon, authenticated;

CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT FROM public."Profile" WHERE id = auth.uid()::text AND role = 'ADMIN') $$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DROP POLICY "Users can view all profiles" ON public."Profile";
CREATE POLICY "Read own or administered profiles" ON public."Profile"
  FOR SELECT TO authenticated USING (id = auth.uid()::text OR public.is_admin());
GRANT SELECT ON public."Profile" TO authenticated;
GRANT INSERT (id,email,name,phone,"avatarUrl","sellerType"),
  UPDATE (name,phone,"avatarUrl","sellerType","updatedAt") ON public."Profile" TO authenticated;
CREATE POLICY "Administer listings" ON public."Property" FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY "Anyone can view property images" ON public."PropertyImage";
CREATE POLICY "Read images of visible listings" ON public."PropertyImage" FOR SELECT
  USING (EXISTS (SELECT FROM public."Property" WHERE id = "PropertyImage"."propertyId"));
CREATE POLICY "Review inquiries" ON public."Inquiry" FOR SELECT TO authenticated USING (public.is_admin());

CREATE FUNCTION public.set_profile_role(target_id text, new_role public."UserRole")
RETURNS public."Profile" LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result public."Profile";
BEGIN
  IF NOT public.is_admin() OR target_id = auth.uid()::text THEN
    RAISE insufficient_privilege;
  END IF;
  UPDATE public."Profile" SET role = new_role, "updatedAt" = now()
    WHERE id = target_id RETURNING * INTO STRICT result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.set_profile_role(text, public."UserRole") FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_profile_role(text, public."UserRole") TO authenticated;
ALTER FUNCTION public.handle_new_user() SET search_path = '';
