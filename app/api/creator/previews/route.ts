import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function context() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return { error: "Preview manager is not configured.", status: 503 } as const;
  const store = await cookies();
  const session = createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => { try { values.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {} },
    },
  });
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) return { error: "Sign in is required.", status: 401 } as const;
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  return { admin, user } as const;
}

async function ownedDraft(admin: ReturnType<typeof createClient>, listingId: string, userId: string) {
  const { data, error } = await admin.from("listings").select("id,status,creator_id")
    .eq("id", listingId).eq("creator_id", userId).maybeSingle();
  if (error || !data) return { ok: false as const, status: 404, error: "Listing not found." };
  if (!["draft", "rejected"].includes(data.status)) return { ok: false as const, status: 409, error: "Previews can only be managed while the listing is a draft or rejected." };
  return { ok: true as const };
}

export async function GET(request: Request) {
  const ctx = await context();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const listingId = new URL(request.url).searchParams.get("listingId") || "";
  if (!UUID.test(listingId)) return NextResponse.json({ error: "A valid listing ID is required." }, { status: 400 });
  const owned = await ownedDraft(ctx.admin, listingId, ctx.user.id);
  if (!owned.ok) return NextResponse.json({ error: owned.error }, { status: owned.status });
  const { data, error } = await ctx.admin.from("listing_files")
    .select("id,original_filename,mime_type,size_bytes,scan_status,preview_order,preview_hidden,created_at")
    .eq("listing_id", listingId).in("mime_type", IMAGE_TYPES)
    .order("preview_hidden", { ascending: true }).order("preview_order", { ascending: true }).order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Could not load preview images. Apply the latest database migration." }, { status: 500 });
  return NextResponse.json({ previews: data || [] });
}

export async function PATCH(request: Request) {
  const ctx = await context();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  let body: { listingId?: unknown; action?: unknown; fileId?: unknown; fileIds?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (typeof body.listingId !== "string" || !UUID.test(body.listingId)) return NextResponse.json({ error: "A valid listing ID is required." }, { status: 400 });
  const owned = await ownedDraft(ctx.admin, body.listingId, ctx.user.id);
  if (!owned.ok) return NextResponse.json({ error: owned.error }, { status: owned.status });

  if (body.action === "remove") {
    if (typeof body.fileId !== "string" || !UUID.test(body.fileId)) return NextResponse.json({ error: "A valid preview ID is required." }, { status: 400 });
    const { data, error } = await ctx.admin.from("listing_files").update({ preview_hidden: true })
      .eq("id", body.fileId).eq("listing_id", body.listingId).in("mime_type", IMAGE_TYPES).select("id").maybeSingle();
    if (error) return NextResponse.json({ error: "Could not remove this preview." }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Preview not found for this listing." }, { status: 404 });
    return NextResponse.json({ success: true });
  }

  if (body.action === "reorder") {
    if (!Array.isArray(body.fileIds) || body.fileIds.length > 8 || body.fileIds.some(id => typeof id !== "string" || !UUID.test(id)) || new Set(body.fileIds).size !== body.fileIds.length) {
      return NextResponse.json({ error: "Choose up to eight unique preview images." }, { status: 400 });
    }
    const { data: rows, error: findError } = await ctx.admin.from("listing_files").select("id")
      .eq("listing_id", body.listingId).eq("preview_hidden", false).eq("scan_status", "clean")
      .in("mime_type", IMAGE_TYPES).in("id", body.fileIds);
    if (findError || (rows || []).length !== body.fileIds.length) return NextResponse.json({ error: "One or more previews are unavailable or not approved by the scanner." }, { status: 409 });
    for (let index = 0; index < body.fileIds.length; index++) {
      const { error } = await ctx.admin.from("listing_files").update({ preview_order: index + 1 })
        .eq("id", body.fileIds[index]).eq("listing_id", body.listingId).eq("scan_status", "clean").eq("preview_hidden", false);
      if (error) return NextResponse.json({ error: "Could not save the complete preview order. Refresh and try again." }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: "Unsupported preview action." }, { status: 400 });
}
