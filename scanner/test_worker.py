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

if __name__ == "__main__":
    unittest.main()
