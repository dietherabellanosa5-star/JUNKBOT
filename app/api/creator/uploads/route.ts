import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 1024 * 1024;
const BUCKET = "listing-quarantine";
const TYPES: Record<string, string> = {
  zip: "application/zip", mcpack: "application/zip", mcaddon: "application/zip", mcworld: "application/zip",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  lua: "text/plain", luau: "text/plain", rbxm: "application/octet-stream", rbxmx: "application/xml", rbxl: "application/octet-stream", rbxlx: "application/xml",
  ogg: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav", glb: "model/gltf-binary",
};

function detectType(bytes: Buffer, ext: string): boolean {
  if (["zip", "mcpack", "mcaddon", "mcworld"].includes(ext)) {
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
  if (["rbxm", "rbxl"].includes(ext)) return bytes.length >= 8 && bytes.toString("ascii", 0, 8) === "<roblox!";
  if (["rbxmx", "rbxlx"].includes(ext)) {
    if (bytes.includes(0)) return false;
    const text = bytes.toString("utf8").replace(/^\\uFEFF/, "").trimStart();
    return text.startsWith("<?xml") || text.startsWith("<roblox");
  }
  if (["lua", "luau"].includes(ext)) {
    if (bytes.includes(0)) return false;
    try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); return true; }
    catch { return false; }
  }
  return false;
}

function safeFilename(name: string): string {
  const cleaned = name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(-100);
  return cleaned || "upload.bin";
}

async function readBoundedBody(request: Request): Promise<Buffer> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("empty");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new Error("too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), total);
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json({ error: "Upload service is not configured." }, { status: 503 });
  }

  const declaredLengthHeader = request.headers.get("content-length");
  if (!declaredLengthHeader || !/^\d+$/.test(declaredLengthHeader)) {
    return NextResponse.json({ error: "A valid Content-Length header is required for bounded uploads." }, { status: 411 });
  }
  if (Number(declaredLengthHeader) < 1 || Number(declaredLengthHeader) > MAX_REQUEST_BYTES) {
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
  if (profile?.role === "creator") {
    const { data: suspended, error: suspensionError } = await session.rpc("creator_is_suspended", { p_creator_id: user.id });
    if (suspensionError) return NextResponse.json({ error: "Account restriction status could not be verified. Uploads are paused for safety." }, { status: 503 });
    if (suspended === true) return NextResponse.json({ error: "Your creator account is currently suspended from uploading and publishing. Check your creator dashboard for details." }, { status: 403 });
  }

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: quotaAllowed, error: quotaError } = await admin.rpc("consume_creator_upload_quota", { p_user_id: user.id });
  if (quotaError) {
    return NextResponse.json({ error: "Upload protection is temporarily unavailable." }, { status: 503 });
  }
  if (quotaAllowed !== true) {
    return NextResponse.json({ error: "Upload limit reached. Try again after the hourly limit resets." }, { status: 429 });
  }

  let body: Buffer;
  try { body = await readBoundedBody(request); }
  catch (error) {
    const tooLarge = error instanceof Error && error.message === "too_large";
    return NextResponse.json({ error: tooLarge ? "Upload request exceeds the 50 MB limit." : "Could not read the upload request." }, { status: tooLarge ? 413 : 400 });
  }

  let form: FormData;
  try {
    form = await new Request(request.url, { method: "POST", headers: request.headers, body: new Uint8Array(body) }).formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload form." }, { status: 400 });
  }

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

  const { data: listing, error: listingError } = await admin.from("listings")
    .select("id,creator_id,status,compatibility").eq("id", listingId).maybeSingle();
  if (listingError || !listing || listing.creator_id !== user.id || !["draft", "rejected"].includes(listing.status)) {
    return NextResponse.json({ error: "You can only upload to your own draft or rejected listing." }, { status: 403 });
  }
  const robloxOnlyExtensions = ["rbxm", "rbxmx", "rbxl", "rbxlx", "lua", "luau"];
  const bedrockOnlyExtensions = ["mcpack", "mcaddon", "mcworld"];
  if (listing.compatibility === "minecraft_bedrock" && robloxOnlyExtensions.includes(ext)) {
    return NextResponse.json({ error: "This is a Minecraft Bedrock listing. Roblox Studio files cannot be uploaded here." }, { status: 415 });
  }
  if (listing.compatibility === "roblox_studio_asset" && bedrockOnlyExtensions.includes(ext)) {
    return NextResponse.json({ error: "This is a Roblox Studio listing. Minecraft Bedrock packages cannot be uploaded here." }, { status: 415 });
  }
  const { data: version, error: versionError } = await admin.from("listing_versions")
    .select("id").eq("id", versionId).eq("listing_id", listingId).maybeSingle();
  if (versionError || !version) return NextResponse.json({ error: "Version does not belong to this listing." }, { status: 400 });

  const isPreviewImage = ["png", "jpg", "jpeg", "webp"].includes(ext);
  let previewOrder = 0;
  if (isPreviewImage) {
    const { count, error: previewCountError } = await admin.from("listing_files")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", listingId).in("mime_type", ["image/png", "image/jpeg", "image/webp"])
      .eq("preview_hidden", false);
    if (previewCountError) return NextResponse.json({ error: "Preview limit could not be verified. Apply the latest database migration." }, { status: 503 });
    if ((count || 0) >= 8) return NextResponse.json({ error: "This listing already has eight visible preview images. Hide one before uploading another." }, { status: 409 });
    previewOrder = (count || 0) + 1;
  }

  const storagePath = `${user.id}/${listingId}/${randomUUID()}-${originalName}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: mimeType, cacheControl: "0", upsert: false,
  });
  if (uploadError) return NextResponse.json({ error: "Could not store the file in quarantine." }, { status: 502 });

  const { data: record, error: recordError } = await admin.from("listing_files").insert({
    listing_id: listingId, version_id: versionId, storage_path: storagePath,
    original_filename: originalName, mime_type: mimeType, size_bytes: bytes.length,
    sha256, scan_status: "quarantined", preview_order: previewOrder, preview_hidden: false,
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
