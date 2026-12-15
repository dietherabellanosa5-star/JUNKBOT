import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "listing-quarantine";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function GET(_request: Request, context: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await context.params;
  if (!UUID.test(fileId)) return NextResponse.json({ error: "Invalid preview ID." }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Preview service is not configured." }, { status: 503 });

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: file, error: fileError } = await admin.from("listing_files")
    .select("id,listing_id,version_id,storage_path,mime_type,scan_status")
    .eq("id", fileId).maybeSingle();

  if (fileError) return NextResponse.json({ error: "Could not verify preview." }, { status: 500 });
  if (!file || file.scan_status !== "clean" || !IMAGE_TYPES.has(file.mime_type)) {
    return NextResponse.json({ error: "Preview is not approved." }, { status: 404 });
  }

  const [{ data: listing, error: listingError }, { data: version, error: versionError }] = await Promise.all([
    admin.from("listings").select("id,status").eq("id", file.listing_id).maybeSingle(),
    admin.from("listing_versions").select("id").eq("id", file.version_id).eq("listing_id", file.listing_id).maybeSingle(),
  ]);
  if (listingError || versionError) return NextResponse.json({ error: "Could not verify preview ownership." }, { status: 500 });
  if (!listing || listing.status !== "published" || !version) {
    return NextResponse.json({ error: "Preview is not publicly available." }, { status: 404 });
  }

  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(file.storage_path, 60);
  if (error || !data?.signedUrl) return NextResponse.json({ error: "Could not create preview link." }, { status: 502 });

  try {
    const signed = new URL(data.signedUrl);
    const project = new URL(url);
    if (signed.origin !== project.origin || signed.protocol !== project.protocol) {
      return NextResponse.json({ error: "Storage returned an unexpected preview destination." }, { status: 502 });
    }
    return NextResponse.redirect(signed, {
      status: 302,
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=30",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Storage returned an invalid preview link." }, { status: 502 });
  }
}
