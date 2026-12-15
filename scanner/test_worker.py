import io
import unittest
import zipfile
from worker import inspect_archive

def make_zip(entries):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in entries:
            archive.writestr(name, data)
    return output.getvalue()

class ArchiveInspectionTests(unittest.TestCase):
    def test_valid_archive_passes(self):
        ok, _ = inspect_archive(make_zip([("manifest.json", b"{}"), ("textures/a.png", b"png")]))
        self.assertTrue(ok)

    def test_parent_traversal_is_rejected(self):
        ok, reason = inspect_archive(make_zip([("../outside.txt", b"x")]))
        self.assertFalse(ok)
        self.assertIn("path", reason.lower())

    def test_absolute_path_is_rejected(self):
        ok, _ = inspect_archive(make_zip([("/outside.txt", b"x")]))
        self.assertFalse(ok)

    def test_nested_archive_is_rejected(self):
        ok, reason = inspect_archive(make_zip([("nested/addon.mcpack", b"not-an-archive")]))
        self.assertFalse(ok)
        self.assertIn("Nested archive", reason)

    def test_duplicate_path_is_rejected(self):
        ok, _ = inspect_archive(make_zip([("same.txt", b"a"), ("same.txt", b"b")]))
        self.assertFalse(ok)


    def test_backslash_traversal_is_rejected(self):
        ok, reason = inspect_archive(make_zip([(r"..\\outside.txt", b"x")]))
        self.assertFalse(ok)
        self.assertIn("path", reason.lower())

    def test_symbolic_link_is_rejected(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as archive:
            info = zipfile.ZipInfo("link")
            info.create_system = 3
            info.external_attr = (0o120777 << 16)
            archive.writestr(info, "target")
        ok, reason = inspect_archive(output.getvalue())
        self.assertFalse(ok)
        self.assertIn("symbolic link", reason.lower())

    def test_high_compression_ratio_is_rejected(self):
        ok, reason = inspect_archive(make_zip([("repeat.txt", b"A" * 200_000)]))
        self.assertFalse(ok)
        self.assertIn("compression ratio", reason.lower())

    def test_invalid_archive_is_rejected(self):
        ok, _ = inspect_archive(b"not a zip archive")
        self.assertFalse(ok)


from unittest.mock import patch
from worker import update_record, claim_batch

class ScannerClaimFencingTests(unittest.TestCase):
    @patch("worker.api_request")
    def test_claim_batch_requests_one_file(self, mocked_request):
        mocked_request.return_value = b"[]"
        self.assertEqual(claim_batch(), [])
        mocked_request.assert_called_once_with(
            "rpc/claim_quarantined_files", "POST", {"p_limit": 1}
        )


    @patch("worker.api_request")
    def test_update_is_scoped_to_claim_token(self, mocked_request):
        mocked_request.return_value = b'[{"id":"file-1"}]'
        update_record("file-1", "token-123", {"scan_status": "clean"})
        args = mocked_request.call_args.args
        self.assertIn("scanner_claim_token=eq.token-123", args[0])
        self.assertIn("scan_status=eq.quarantined", args[0])
        self.assertEqual(args[1], "PATCH")

    @patch("worker.api_request")
    def test_replaced_claim_cannot_be_updated(self, mocked_request):
        mocked_request.return_value = b"[]"
        with self.assertRaisesRegex(RuntimeError, "claim expired or was replaced"):
            update_record("file-1", "stale-token", {"scan_status": "clean"})

    def test_missing_claim_token_is_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "claim token is missing"):
            update_record("file-1", None, {"scan_status": "clean"})

if __name__ == "__main__":
    unittest.main()
