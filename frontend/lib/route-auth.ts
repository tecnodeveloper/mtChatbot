import type { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createRouteClient } from "@/lib/supabase/route";

/**
 * The signed-in user for a route handler, or null when nobody is signed in.
 * Same check as lib/finalize-session.ts and api/chat/topic: the Supabase session cookie first,
 * then the sb-access-token cookie that /api/auth/login sets.
 * Routes that read with the service-role key must derive the user from here, never from the URL.
 */
export async function getRouteUser(req: NextRequest, res: NextResponse): Promise<User | null> {
  const supabase = createRouteClient(req, res);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) return user;

  const sbAccessToken = req.cookies.get("sb-access-token")?.value;
  if (!sbAccessToken) return null;
  const { data } = await supabase.auth.getUser(sbAccessToken);
  return data?.user ?? null;
}
