import hashlib
import hmac
import io
import json
import os
import posixpath
import re
import socket
import struct
import time
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
CLAMD_HOST = os.getenv("CLAMD_HOST", "clamav")
CLAMD_PORT = int(os.getenv("CLAMD_PORT", "3310"))
POLL_SECONDS = int(os.getenv("POLL_SECONDS", "15"))
MAX_DOWNLOAD = 50 * 1024 * 1024
MAX_ENTRIES = 2000
MAX_TOTAL_UNCOMPRESSED = 250 * 1024 * 1024
MAX_ENTRY_UNCOMPRESSED = 100 * 1024 * 1024
MAX_RATIO = 100
ARCHIVE_EXTENSIONS = {".zip", ".mcpack", ".mcaddon", ".mcworld"}
NESTED_ARCHIVE_EXTENSIONS = {
    ".zip", ".mcpack", ".mcaddon", ".mcworld", ".7z", ".rar", ".tar", ".gz",
    ".bz2", ".xz", ".jar", ".apk"
}

def api_request(path, method="GET", payload=None, storage=False):
    if not SUPABASE_URL or not SERVICE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured")
    base = SUPABASE_URL + ("/storage/v1/" if storage else "/rest/v1/")
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"apikey": SERVICE_KEY, "Authorization": "Bearer " + SERVICE_KEY}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if method == "PATCH":
        headers["Prefer"] = "return=representation"
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=90) as response:
        if storage:
            body = response.read(MAX_DOWNLOAD + 1)
            if len(body) > MAX_DOWNLOAD:
                raise ValueError("Stored object exceeds scanner size limit")
            return body
        return response.read()

def claim_batch():
    raw = api_request("rpc/claim_quarantined_files", "POST", {"p_limit": 1})
    return json.loads(raw.decode("utf-8"))

def download_object(storage_path):
    encoded = urllib.parse.quote(storage_path, safe="/")
    raw = api_request("object/listing-quarantine/" + encoded, storage=True)
    if len(raw) > MAX_DOWNLOAD:
        raise ValueError("Stored object exceeds scanner size limit")
    return raw

def clamd_command(command):
    with socket.create_connection((CLAMD_HOST, CLAMD_PORT), timeout=15) as sock:
        sock.sendall(b"z" + command.encode("ascii") + b"\0")
        sock.settimeout(20)
        response = sock.recv(4096)
    return response.decode("utf-8", errors="replace").strip("\0\r\n ")

def clam_scan(data):
    with socket.create_connection((CLAMD_HOST, CLAMD_PORT), timeout=20) as sock:
        sock.settimeout(180)
        sock.sendall(b"zINSTREAM\0")
        for offset in range(0, len(data), 1024 * 1024):
            chunk = data[offset:offset + 1024 * 1024]
            sock.sendall(struct.pack("!I", len(chunk)))
            sock.sendall(chunk)
        sock.sendall(struct.pack("!I", 0))
        chunks = []
        while True:
            part = sock.recv(4096)
            if not part:
                break
            chunks.append(part)
            if b"\0" in part or b"\n" in part:
                break
    result = b"".join(chunks).decode("utf-8", errors="replace").strip("\0\r\n ")
    if result.endswith(" OK"):
        return "clean", result
    if result.endswith(" FOUND"):
        return "infected", result
    raise RuntimeError("ClamAV scan failed: " + result[:300])

def inspect_archive(data):
    try:
        with zipfile.ZipFile(io.BytesIO(data), "r") as archive:
            infos = archive.infolist()
            if len(infos) > MAX_ENTRIES:
                return False, "Archive contains too many entries"
            total = 0
            seen = set()
            for info in infos:
                raw_name = info.filename.replace("\\", "/")
                if "\x00" in raw_name or raw_name.startswith("/") or re.match(r"^[a-zA-Z]:", raw_name):
                    return False, "Archive contains an absolute or invalid path"
                normalized = posixpath.normpath(raw_name)
                if normalized in ("", ".") or normalized == ".." or normalized.startswith("../") or ".." in raw_name.split("/"):
                    return False, "Archive contains a path traversal entry"
                key = normalized.casefold()
                if key in seen:
                    return False, "Archive contains duplicate paths"
                seen.add(key)
                mode = (info.external_attr >> 16) & 0xFFFF
                if mode and (mode & 0o170000) == 0o120000:
                    return False, "Archive contains a symbolic link"
                if info.flag_bits & 0x1:
                    return False, "Encrypted archive entries are not accepted"
                if info.file_size > MAX_ENTRY_UNCOMPRESSED:
                    return False, "Archive entry exceeds the uncompressed size limit"
                total += info.file_size
                if total > MAX_TOTAL_UNCOMPRESSED:
                    return False, "Archive exceeds the total uncompressed size limit"
                if info.file_size and info.compress_size == 0:
                    return False, "Archive has an invalid compression size"
                if info.compress_size and info.file_size / info.compress_size > MAX_RATIO:
                    return False, "Archive exceeds the compression ratio limit"
                if not info.is_dir():
                    actual_size = 0
                    with archive.open(info, "r") as entry_stream:
                        while True:
                            chunk = entry_stream.read(1024 * 1024)
                            if not chunk:
                                break
                            actual_size += len(chunk)
                            if actual_size > MAX_ENTRY_UNCOMPRESSED:
                                return False, "Archive entry expands beyond the safety limit"
                            if actual_size > info.file_size:
                                return False, "Archive entry size metadata is inconsistent"
                    if actual_size != info.file_size:
                        return False, "Archive entry size metadata is inconsistent"
                suffix = posixpath.splitext(normalized)[1].lower()
                if suffix in NESTED_ARCHIVE_EXTENSIONS:
                    return False, "Nested archive files are not accepted"
                if not info.is_dir() and mode and (mode & 0o170000) not in (0, 0o100000):
                    return False, "Archive contains a special filesystem entry"
            return True, "Archive structure passed preflight"
    except (zipfile.BadZipFile, OSError, RuntimeError, ValueError) as exc:
        return False, "Archive could not be safely inspected: " + str(exc)[:180]

def update_record(file_id, claim_token, values):
    if not claim_token:
        raise RuntimeError("Scanner claim token is missing")
    query = urllib.parse.urlencode({
        "id": "eq." + file_id,
        "scan_status": "eq.quarantined",
        "scanner_claim_token": "eq." + claim_token,
    })
    updated = api_request("listing_files?" + query, "PATCH", values)
    if not json.loads(updated.decode("utf-8")):
        raise RuntimeError("Scanner claim expired or was replaced; result was not written")

def cleanup_orphaned_objects():
    """Delete only old private-bucket objects with no listing_files metadata row.

    Disabled by default. Enable explicitly after testing in a non-production
    project. Objects younger than the configured grace period are never touched.
    """
    if os.getenv("ORPHAN_CLEANUP_ENABLED", "false").lower() != "true":
        return
    grace_hours = max(24, int(os.getenv("ORPHAN_CLEANUP_GRACE_HOURS", "48")))
    cutoff = datetime.now(timezone.utc).timestamp() - grace_hours * 3600
    cutoff_iso = datetime.fromtimestamp(cutoff, timezone.utc).isoformat()
    referenced = set()
    offset = 0
    page_size = 1000
    while True:
        query = urllib.parse.urlencode({"select": "storage_path", "limit": page_size, "offset": offset})
        rows = json.loads(api_request("listing_files?" + query).decode("utf-8"))
        for row in rows:
            path = row.get("storage_path")
            if isinstance(path, str) and path:
                referenced.add(path)
        if len(rows) < page_size:
            break
        offset += page_size

    offset = 0
    orphan_candidates = []
    page_size = 1000
    while True:
        query = urllib.parse.urlencode({
            "select": "name,created_at",
            "bucket_id": "eq.listing-quarantine",
            "created_at": "lt." + cutoff_iso,
            "limit": page_size,
            "offset": offset,
        })
        objects = json.loads(api_request("storage.objects?" + query).decode("utf-8"))
        for obj in objects:
            name = obj.get("name")
            created_at = obj.get("created_at")
            if not isinstance(name, str) or not name or not isinstance(created_at, str):
                continue
            try:
                created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            except ValueError:
                continue
            if created.timestamp() < cutoff and name not in referenced:
                orphan_candidates.append(name)
        if len(objects) < page_size:
            break
        offset += page_size

    deleted = 0
    dry_run = os.getenv("ORPHAN_CLEANUP_DRY_RUN", "true").lower() != "false"
    for name in orphan_candidates:
        if dry_run:
            print(json.dumps({"orphan_candidate": name, "action": "dry_run"}), flush=True)
            continue
        encoded = urllib.parse.quote(name, safe="/")
        api_request("object/listing-quarantine/" + encoded, "DELETE", storage=True)
        deleted += 1
        print(json.dumps({"orphan_removed": name}), flush=True)
    print(json.dumps({"orphan_cleanup": "complete", "candidates": len(orphan_candidates),
                      "deleted": deleted, "grace_hours": grace_hours,
                      "dry_run": os.getenv("ORPHAN_CLEANUP_DRY_RUN", "true").lower() != "false"}), flush=True)


def process_file(item, engine_version):
    file_id = item["id"]
    claim_token = item.get("scanner_claim_token")
    claimed = {"scanner_claimed_at": None, "scanner_claim_token": None}
    try:
        data = download_object(item["storage_path"])
        if len(data) != int(item["size_bytes"]):
            raise ValueError("Downloaded object size does not match metadata")
        expected_hash = item.get("sha256")
        actual_hash = hashlib.sha256(data).hexdigest()
        if not expected_hash or not hmac.compare_digest(actual_hash, str(expected_hash).lower()):
            raise ValueError("Downloaded object SHA-256 does not match upload metadata")
        malware_result, malware_message = clam_scan(data)
        extension = os.path.splitext(item["original_filename"])[1].lower()
        archive_status = "not_required"
        archive_ok = True
        archive_message = "Archive inspection not required"
        if extension in ARCHIVE_EXTENSIONS:
            archive_ok, archive_message = inspect_archive(data)
            archive_status = "passed" if archive_ok else "rejected"

        now = datetime.now(timezone.utc).isoformat()
        values = {
            **claimed,
            "malware_scan_status": malware_result,
            "archive_inspection_status": archive_status,
            "scan_engine": "ClamAV",
            "scan_engine_version": engine_version,
            "scan_completed_at": now,
            "scanner_last_error": None,
        }
        if malware_result == "infected" or not archive_ok:
            values["scan_status"] = "rejected"
            values["scanner_last_error"] = (
                malware_message if malware_result == "infected" else archive_message
            )[:500]
        else:
            values["scan_status"] = "clean"
        update_record(file_id, claim_token, values)
        print(json.dumps({"file_id": file_id, "status": values["scan_status"],
                          "malware": malware_result, "archive": archive_status}), flush=True)
    except Exception as exc:
        try:
            update_record(file_id, claim_token, {
                **claimed,
                "malware_scan_status": "error",
                "scanner_last_error": str(exc)[:500],
            })
        except Exception as update_exc:
            print(json.dumps({"file_id": file_id, "error": str(exc)[:300],
                              "update_error": str(update_exc)[:200]}), flush=True)
        else:
            print(json.dumps({"file_id": file_id, "error": str(exc)[:500]}), flush=True)

def main():
    last_cleanup = 0.0
    while True:
        try:
            version = clamd_command("VERSION")
            if not version.startswith("ClamAV "):
                raise RuntimeError("Unexpected ClamAV version response: " + version)
            batch = claim_batch()
            for item in batch:
                process_file(item, version)
            cleanup_interval = max(3600, int(os.getenv("ORPHAN_CLEANUP_INTERVAL_SECONDS", "21600")))
            now = time.monotonic()
            if now - last_cleanup >= cleanup_interval:
                cleanup_orphaned_objects()
                last_cleanup = now
        except Exception as exc:
            print(json.dumps({"worker_error": str(exc)[:500]}), flush=True)
        time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    main()
