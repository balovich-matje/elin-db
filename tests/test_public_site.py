import tempfile
import unittest
from pathlib import Path

from build_public_site import public_data, stage_public


class PublicSiteTest(unittest.TestCase):
    def test_strips_nested_local_fields_but_preserves_game_facts(self):
        source = {"furniturePrefixes": ["private"], "database": {"thing:x": {"name": "x", "description": "local", "icon": "art",
                                          "abilities": [{"detail": "local", "notes": ["local"], "baseCost": 2}]}}}
        self.assertEqual(public_data(source), {"database": {"thing:x": {
            "name": "x", "abilities": [{"notes": [], "baseCost": 2}]}}})

    def test_refuses_to_deploy_from_a_nonempty_output_directory(self):
        with tempfile.TemporaryDirectory() as root:
            out = Path(root)
            asset = out / "local-only.png"
            asset.touch()
            with self.assertRaisesRegex(ValueError, "must be empty"):
                stage_public(out)
            self.assertTrue(asset.exists())
