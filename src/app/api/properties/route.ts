import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIP, RATE_LIMITS, rateLimitHeaders } from "@/lib/rate-limit";
import { roomGroupFilter } from "@/lib/property-search";
import { PROPERTY_TYPE_LABELS } from "@/constants/property-types";
import { sanitizeSearchInput } from "@/lib/security";

// GET /api/properties - List properties with filters and pagination
export async function GET(request: NextRequest) {
  try {
    // Rate limiting for search - 120 requests per minute
    const clientIP = getClientIP(request);
    const rateLimitResult = checkRateLimit(`search:${clientIP}`, RATE_LIMITS.search);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: "Demasiadas solicitudes. Intenta de nuevo en un momento." },
        { status: 429, headers: rateLimitHeaders(rateLimitResult) }
      );
    }

    const supabase = await createClient();
    const { searchParams } = new URL(request.url);

    // Pagination
    const page = Number(searchParams.get("page") || "1");
    const limit = Number(searchParams.get("limit") || "12");
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100
        || !Number.isSafeInteger(page * limit)) {
      return NextResponse.json({ error: "Paginación inválida" }, { status: 400 });
    }
    const offset = (page - 1) * limit;

    // Filters
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const state = searchParams.get("state");
    const municipality = searchParams.get("municipality");
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const minBedrooms = searchParams.get("minBedrooms");
    const maxBedrooms = searchParams.get("maxBedrooms");
    const minBathrooms = searchParams.get("minBathrooms");
    const maxBathrooms = searchParams.get("maxBathrooms");
    const featured = searchParams.get("featured");
    const search = searchParams.get("search");
    const ownerId = searchParams.get("ownerId");

    // Sorting
    const sortBy = searchParams.get("sortBy") || "createdAt";
    const sortOrder = searchParams.get("sortOrder") || "desc";

    // Build query
    let query = supabase
      .from("Property")
      .select(`
        *,
        PropertyImage (
          id,
          url,
          alt,
          order
        ),
        Profile:PublicProfile!Property_ownerId_fkey (id, name, avatarUrl, sellerType)
      `, { count: 'exact' })
      .is("deletedAt", null);

    if (searchParams.get("scope") === "mine") {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      query = query.eq("ownerId", user.id);
    } else {
      query = query.eq("active", true);
    }
    for (const [key, column] of [["bedroomGroups", "bedrooms"], ["bathroomGroups", "bathrooms"]] as const) {
      const groups = searchParams.get(key);
      if (!groups) continue;
      const expression = roomGroupFilter(column, groups);
      if (!expression) return NextResponse.json({ error: "Filtro de habitaciones inválido" }, { status: 400 });
      query = query.or(expression);
    }

    // Apply filters
    if (type) {
      const types = type.split(",");
      if (types.some(value => !Object.hasOwn(PROPERTY_TYPE_LABELS, value))) {
        return NextResponse.json({ error: "Tipo de propiedad inválido" }, { status: 400 });
      }
      query = query.in("type", types);
    }
    if (status) query = query.eq("status", status);
    if (state) query = query.eq("state", state);
    if (municipality) query = query.eq("municipality", municipality);
    if (minPrice) query = query.gte("price", parseFloat(minPrice));
    if (maxPrice) query = query.lte("price", parseFloat(maxPrice));
    if (minBedrooms) query = query.gte("bedrooms", parseInt(minBedrooms));
    if (maxBedrooms) query = query.lte("bedrooms", parseInt(maxBedrooms));
    if (minBathrooms) query = query.gte("bathrooms", parseFloat(minBathrooms));
    if (maxBathrooms) query = query.lte("bathrooms", parseFloat(maxBathrooms));
    if (featured === "true") query = query.eq("featured", true);
    if (ownerId) query = query.eq("ownerId", ownerId);
    if (search) {
      // Sanitize search input to prevent injection
      const sanitizedSearch = sanitizeSearchInput(search).replace(/[(),.*]/g, " ").trim();
      if (sanitizedSearch) {
        query = query.or(`title.ilike.%${sanitizedSearch}%,description.ilike.%${sanitizedSearch}%,colonia.ilike.%${sanitizedSearch}%,municipality.ilike.%${sanitizedSearch}%,state.ilike.%${sanitizedSearch}%,postalCode.ilike.%${sanitizedSearch}%`);
      }
    }

    // Apply sorting and pagination
    query = query
      .order(sortBy, { ascending: sortOrder === "asc" })
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1);

    const { data: properties, error, count } = await query;

    if (error) {
      console.error("Supabase error:", error);
      return NextResponse.json(
        { error: "Failed to fetch properties" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      properties: properties || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching properties:", error);
    return NextResponse.json(
      { error: "Failed to fetch properties" },
      { status: 500 }
    );
  }
}

// POST /api/properties - Create a new property
export async function POST(request: NextRequest) {
  try {
    // Rate limiting - 20 property creations per hour
    const clientIP = getClientIP(request);
    const rateLimitResult = checkRateLimit(`createProperty:${clientIP}`, RATE_LIMITS.createProperty);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: "Has alcanzado el limite de publicaciones. Intenta mas tarde." },
        { status: 429, headers: rateLimitHeaders(rateLimitResult) }
      );
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    if ((body.images !== undefined && (!Array.isArray(body.images) ||
        body.images.some((url: unknown) => typeof url !== "string" || !/^https?:\/\//.test(url)))) ||
        (body.draftId !== undefined && (typeof body.draftId !== "string" ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.draftId)))) {
      return NextResponse.json({ error: "Galería o identificador inválido" }, { status: 400 });
    }

    // Validate required fields
    const requiredFields = [
      "title", "description", "type", "status", "price",
      "street", "colonia", "municipality", "state", "postalCode"
    ];

    for (const field of requiredFields) {
      if (!body[field]) {
        return NextResponse.json(
          { error: `Missing required field: ${field}` },
          { status: 400 }
        );
      }
    }

    // Generate slug from title
    const baseSlug = body.title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // Remove accents
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    // Make slug unique by adding a random suffix
    const slug = `${baseSlug}-${crypto.randomUUID()}`;

    // Legacy accounts may predate the auth.users signup trigger.
    const { error: profileError } = await supabase.from("Profile").upsert({
      id: user.id,
      email: user.email!,
      name: user.user_metadata?.full_name || user.user_metadata?.name,
      avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture,
      sellerType: body.sellerType,
    }, { onConflict: "id", ignoreDuplicates: true });
    if (profileError) throw profileError;

    const { data: property, error } = await supabase.rpc("publish_listing", {
      listing: { ...body, slug },
      photos: body.images ?? [],
      draft_id: body.draftId ?? crypto.randomUUID(),
    });

    if (error) {
      console.error("Supabase error:", error);
      return NextResponse.json(
        { error: "Failed to create property" },
        { status: 500 }
      );
    }

    return NextResponse.json(property, { status: 201 });
  } catch (error) {
    console.error("Error creating property:", error);
    return NextResponse.json(
      { error: "Failed to create property" },
      { status: 500 }
    );
  }
}
