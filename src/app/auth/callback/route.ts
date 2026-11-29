import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const target = request.cookies.get("urbanify_auth_next")?.value ?? searchParams.get("next") ?? "/";
  let next = new URL("/", origin);
  if (target.startsWith("/") && !target.startsWith("//") && !target.includes("\\")) {
    const candidate = new URL(target, origin);
    if (candidate.origin === origin) next = candidate;
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(next);
      response.cookies.set("urbanify_auth_next", "", { path: "/auth/callback", maxAge: 0 });
      return response;
    }
  }

  // Return the user to an error page with instructions
  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
