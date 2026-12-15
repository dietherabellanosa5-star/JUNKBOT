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

if __name__ == "__main__":
    unittest.main()
