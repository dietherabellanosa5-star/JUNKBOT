import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const BUCKET = "listing-quarantine";

async function clients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return { error: "Admin upload review is not configured." as const };
  const store = await cookies();
  const session = createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => { try { values.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {} },
    },
  });
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) return { error: "Sign in is required." as const, status: 401 };
  const { data: profile } = await session.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return { error: "Administrator access is required." as const, status: 403 };
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  return { admin, user };
}

export async function GET() {
  const ctx = await clients();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status || 503 });
  const { data, error } = await ctx.admin.from("listing_files")
    .select("id,listing_id,version_id,original_filename,mime_type,size_bytes,sha256,scan_status,created_at,storage_path,malware_scan_status,archive_inspection_status,scan_engine,scan_engine_version,scan_completed_at,scanner_attempts,scanner_last_error,scanner_claimed_at,listings(title,slug,creator_id),listing_versions(version)")
    .in("scan_status", ["quarantined", "rejected"])
    .order("created_at", { ascending: true }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load the quarantine queue." }, { status: 500 });
  const items = (data || []).map(({ storage_path: _privatePath, ...item }) => item);
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const ctx = await clients();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status || 503 });
  let body: { fileId?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (typeof body.fileId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.fileId)) {
    return NextResponse.json({ error: "A valid file ID is required." }, { status: 400 });
  }
  const { data: file, error: findError } = await ctx.admin.from("listing_files")
    .select("id,listing_id,storage_path,scan_status").eq("id", body.fileId).maybeSingle();
  if (findError || !file) return NextResponse.json({ error: "Upload record was not found." }, { status: 404 });
  if (file.scan_status === "clean") return NextResponse.json({ error: "A clean record cannot be rejected through this action." }, { status: 409 });

  if (file.scan_status !== "rejected") {
    const { data: rejected, error } = await ctx.admin.from("listing_files")
      .update({ scan_status: "rejected" })
      .eq("id", file.id)
      .eq("scan_status", "quarantined")
      .select("id")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Could not mark this upload as rejected." }, { status: 500 });
    }

    // A scanner may finish between the initial read and this conditional
    // update. Never delete storage unless the record is confirmed rejected.
    if (!rejected) {
      const { data: latest, error: latestError } = await ctx.admin.from("listing_files")
        .select("scan_status")
        .eq("id", file.id)
        .maybeSingle();
      if (latestError) {
        return NextResponse.json({ error: "Could not verify the upload's current status." }, { status: 500 });
      }
      if (!latest || latest.scan_status !== "rejected") {
        return NextResponse.json({
          error: latest?.scan_status === "clean"
            ? "The scanner approved this file before rejection completed."
            : "The upload status changed. Refresh the quarantine queue and try again.",
        }, { status: 409 });
      }
    }
  }

  const { error: removeError } = await ctx.admin.storage.from(BUCKET).remove([file.storage_path]);
  if (removeError) {
    return NextResponse.json({ error: "The upload is marked rejected, but its private stored object could not be removed. Retry removal from this queue." }, { status: 502 });
  }
  const { error: auditError } = await ctx.admin.from("moderation_actions").insert({
    admin_id: ctx.user.id, listing_id: file.listing_id,
    action: "rejected_quarantined_upload", notes: "Rejected and removed quarantined upload.",
  });
  if (auditError) {
    return NextResponse.json({
      success: true,
      warning: "The private file was removed, but the moderation audit entry could not be saved. Notify the platform owner before further moderation.",
    }, { status: 207 });
  }
  return NextResponse.json({ success: true, message: "Upload rejected and private file removed." });
}
