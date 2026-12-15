import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const BUCKET = "listing-quarantine";
const TYPES: Record<string, string> = {
  zip: "application/zip", mcpack: "application/zip", mcaddon: "application/zip",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  ogg: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav", glb: "model/gltf-binary",
};

function detectType(bytes: Buffer, ext: string): boolean {
  if (["zip", "mcpack", "mcaddon"].includes(ext)) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
      [0x03, 0x05, 0x07].includes(bytes[2]) && [0x04, 0x06, 0x08].includes(bytes[3]);
  }
  if (ext === "png") return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (ext === "jpg" || ext === "jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (ext === "webp") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (ext === "ogg") return bytes.toString("ascii", 0, 4) === "OggS";
  if (ext === "mp3") return bytes.toString("ascii", 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (ext === "wav") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE";
  if (ext === "glb") return bytes.toString("ascii", 0, 4) === "glTF";
  return false;
}

function safeFilename(name: string): string {
  const cleaned = name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(-100);
  return cleaned || "upload.bin";
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json({ error: "Upload service is not configured." }, { status: 503 });
  }

  const declaredLength = Number(request.headers.get("content-length") || "0");
  if (declaredLength > MAX_FILE_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Upload request exceeds the 50 MB limit." }, { status: 413 });
  }

  const cookieStore = await cookies();
  const session = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch {}
      },
    },
  });
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });

  const { data: profile, error: profileError } = await session.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError || (profile?.role !== "creator" && profile?.role !== "admin")) {
    return NextResponse.json({ error: "Approved creator access is required." }, { status: 403 });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Invalid upload form." }, { status: 400 }); }

  const file = form.get("file");
  const listingId = form.get("listingId");
  const versionId = form.get("versionId");
  if (!(file instanceof File) || typeof listingId !== "string" || typeof versionId !== "string") {
    return NextResponse.json({ error: "A file, listing ID, and version ID are required." }, { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(listingId) || !/^[0-9a-f-]{36}$/i.test(versionId)) {
    return NextResponse.json({ error: "Invalid listing or version ID." }, { status: 400 });
  }
  if (file.size < 1 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "Files must be between 1 byte and 50 MB." }, { status: 413 });
  }

  const originalName = safeFilename(file.name);
  const ext = originalName.split(".").pop()?.toLowerCase() || "";
  const mimeType = TYPES[ext];
  if (!mimeType) return NextResponse.json({ error: "This file type is not accepted." }, { status: 415 });

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!detectType(bytes, ext)) {
    return NextResponse.json({ error: "The file contents do not match the file extension." }, { status: 415 });
  }

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: listing, error: listingError } = await admin.from("listings")
    .select("id,creator_id,status").eq("id", listingId).maybeSingle();
  if (listingError || !listing || listing.creator_id !== user.id || !["draft", "rejected"].includes(listing.status)) {
    return NextResponse.json({ error: "You can only upload to your own draft or rejected listing." }, { status: 403 });
  }
  const { data: version, error: versionError } = await admin.from("listing_versions")
    .select("id").eq("id", versionId).eq("listing_id", listingId).maybeSingle();
  if (versionError || !version) return NextResponse.json({ error: "Version does not belong to this listing." }, { status: 400 });

  const storagePath = `${user.id}/${listingId}/${randomUUID()}-${originalName}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: mimeType, cacheControl: "0", upsert: false,
  });
  if (uploadError) return NextResponse.json({ error: "Could not store the file in quarantine." }, { status: 502 });

  const { data: record, error: recordError } = await admin.from("listing_files").insert({
    listing_id: listingId, version_id: versionId, storage_path: storagePath,
    original_filename: originalName, mime_type: mimeType, size_bytes: bytes.length,
    sha256, scan_status: "quarantined",
  }).select("id,scan_status,size_bytes").single();

  if (recordError) {
    await admin.storage.from(BUCKET).remove([storagePath]);
    return NextResponse.json({ error: "File metadata could not be saved; the quarantined upload was rolled back." }, { status: 500 });
  }

  return NextResponse.json({
    upload: record,
    message: "Stored privately for review. The file cannot be downloaded while quarantined.",
  }, { status: 201 });
}
