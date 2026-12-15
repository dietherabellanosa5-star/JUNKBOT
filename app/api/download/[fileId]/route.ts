import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "listing-quarantine";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await context.params;
  if (!UUID.test(fileId)) {
    return NextResponse.json({ error: "Invalid file ID." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json({ error: "Download service is not configured." }, { status: 503 });
  }

  const cookieStore = await cookies();
  const session = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: values => {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch {}
      },
    },
  });
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in is required to download files and keep download history." }, { status: 401 });
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: file, error: fileError } = await admin.from("listing_files")
    .select("id,listing_id,version_id,storage_path,original_filename,scan_status")
    .eq("id", fileId).maybeSingle();

  if (fileError) {
    return NextResponse.json({ error: "Could not verify this download." }, { status: 500 });
  }
  if (!file || file.scan_status !== "clean") {
    return NextResponse.json({ error: "This file is not approved for download." }, { status: 404 });
  }

  const { data: listing, error: listingError } = await admin.from("listings")
    .select("id,status").eq("id", file.listing_id).maybeSingle();
  if (listingError) {
    return NextResponse.json({ error: "Could not verify listing status." }, { status: 500 });
  }
  if (!listing || listing.status !== "published") {
    return NextResponse.json({ error: "This listing is not available for download." }, { status: 404 });
  }

  const { data: version, error: versionError } = await admin.from("listing_versions")
    .select("id").eq("id", file.version_id).eq("listing_id", file.listing_id).maybeSingle();
  if (versionError || !version) {
    return NextResponse.json({ error: "The file version could not be verified." }, { status: 404 });
  }

  const { data, error: signError } = await admin.storage.from(BUCKET)
    .createSignedUrl(file.storage_path, 60, { download: file.original_filename });
  if (signError || !data?.signedUrl) {
    return NextResponse.json({ error: "Could not create a secure download link." }, { status: 502 });
  }

  try {
    const signed = new URL(data.signedUrl);
    const project = new URL(url);
    if (signed.origin !== project.origin || signed.protocol !== project.protocol) {
      return NextResponse.json({ error: "Storage returned an unexpected download destination." }, { status: 502 });
    }
    const { data: recorded, error: historyError } = await admin.rpc("record_listing_download", {
      p_user_id: user.id,
      p_listing_id: file.listing_id,
      p_version_id: file.version_id,
      p_file_id: file.id,
    });
    if (historyError) {
      return NextResponse.json({ error: "Could not record this download. Please try again." }, { status: 503 });
    }
    if (recorded !== true) {
      return NextResponse.json({ error: "Download limit reached. Please wait a few minutes before downloading again." }, { status: 429 });
    }
    return NextResponse.redirect(signed, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Storage returned an invalid download link." }, { status: 502 });
  }
}
