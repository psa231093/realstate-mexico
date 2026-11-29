import { NextRequest, NextResponse } from "next/server";
import { optimizeImage } from "@/lib/image-processing";
import { createClient } from "@/lib/supabase/server";

// POST /api/profile/avatar - Upload avatar image
export async function POST(request: NextRequest) {
  try {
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
      image = await optimizeImage(formData.get("avatar"), true);
    } catch {
      return NextResponse.json({ error: "No se pudo procesar la imagen de perfil." }, { status: 400 });
    }
    const filePath = `${user.id}/${crypto.randomUUID()}.webp`;
    const { data: previous } = await supabase.from("Profile").select("avatarUrl").eq("id", user.id).single();

    // Upload to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, image, {
        contentType: "image/webp",
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      console.error("Error uploading avatar:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload avatar" },
        { status: 500 }
      );
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    // Update profile with new avatar URL
    const { error: updateError } = await supabase
      .from("Profile")
      .update({
        avatarUrl: publicUrl,
        updatedAt: new Date().toISOString(),
      })
      .eq("id", user.id);

    if (updateError) {
      await supabase.storage.from("avatars").remove([filePath]);
      console.error("Error updating profile avatar:", updateError);
      return NextResponse.json(
        { error: "Failed to update profile" },
        { status: 500 }
      );
    }

    const previousPath = previous?.avatarUrl?.slice(publicUrl.lastIndexOf("/" + user.id + "/") + 1);
    if (previousPath?.startsWith(`${user.id}/`) &&
        supabase.storage.from("avatars").getPublicUrl(previousPath).data.publicUrl === previous?.avatarUrl) {
      await supabase.storage.from("avatars").remove([previousPath]);
    }
    return NextResponse.json({ url: publicUrl });
  } catch (error) {
    console.error("Error in avatar upload:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
