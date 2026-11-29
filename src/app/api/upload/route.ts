import { NextRequest, NextResponse } from "next/server";
import { optimizeImage } from "@/lib/image-processing";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIP, RATE_LIMITS, rateLimitHeaders } from "@/lib/rate-limit";

// POST /api/upload - Upload image to Supabase Storage
export async function POST(request: NextRequest) {
  try {
    // Rate limiting - 30 uploads per hour
    const clientIP = getClientIP(request);
    const rateLimitResult = checkRateLimit(`upload:${clientIP}`, RATE_LIMITS.upload);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: "Has alcanzado el limite de subidas. Intenta mas tarde." },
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

    const formData = await request.formData();
    let image;
    try {
      image = await optimizeImage(formData.get("file"));
    } catch {
      return NextResponse.json({ error: "No se pudo procesar la imagen. Usa JPG, PNG, WebP o GIF." }, { status: 400 });
    }
    const fileName = `${user.id}/${crypto.randomUUID()}.webp`;

    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from("property-images")
      .upload(fileName, image, {
        contentType: "image/webp",
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      console.error("Supabase storage error:", error);
      return NextResponse.json(
        { error: "Failed to upload image" },
        { status: 500 }
      );
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from("property-images")
      .getPublicUrl(data.path);

    return NextResponse.json({
      url: urlData.publicUrl,
      path: data.path,
    });
  } catch (error) {
    console.error("Error uploading image:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}

// DELETE /api/upload - Delete image from Supabase Storage
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const path = searchParams.get("path");

    if (!path) {
      return NextResponse.json(
        { error: "Path is required" },
        { status: 400 }
      );
    }

    // Only allow deleting own images
    if (!path.startsWith(`${user.id}/`)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const { error } = await supabase.storage
      .from("property-images")
      .remove([path]);

    if (error) {
      console.error("Supabase storage delete error:", error);
      return NextResponse.json(
        { error: "Failed to delete image" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting image:", error);
    return NextResponse.json(
      { error: "Failed to delete image" },
      { status: 500 }
    );
  }
}
