import unittest

from cooking_options import expand_slot


class CookingOptionsTest(unittest.TestCase):
    def setUp(self):
        self.things = {
            "meat_a": {"name": "Meat A", "category": "meat"},
            "meat_b": {"name": "Meat B", "category": "meat_sub"},
            "fish": {"name": "Fish", "category": "fish"},
            "empty": {"name": "No nutrition", "category": "meat"},
        }
        self.categories = {"meat_sub": {"_parent": "meat"}, "meat": {"_parent": "food"},
                           "fish": {"_parent": "food"}, "food": {"_parent": ""}}
        self.records = {}

    def expand(self, raw):
        slot = {"raw": raw, "documentedCandidates": [], "candidateCoverage": "unknown"}

        def child(category, parent):
            while category:
                if category == parent:
                    return True
                category = self.categories.get(category, {}).get("_parent", "")
            return False

        def record(key):
            ref = f"thing:{key}"
            self.records[ref] = {"name": self.things[key]["name"]}
            return ref

        def nutrition(key):
            if key == "empty":
                return None
            record(key)
            return f"thing:{key}"

        expand_slot(slot, self.things, child, nutrition, record, self.records)
        return slot

    def test_category_expands_all_named_direct_and_nested_matches_with_nutrition(self):
        slot = self.expand("#meat")
        self.assertEqual(slot["documentedCandidates"], ["thing:meat_a", "thing:meat_b"])
        self.assertEqual(slot["candidateCoverage"], "partial")

    def test_category_does_not_match_sibling_or_unusable_rows(self):
        self.things["other"] = {"name": "Other", "category": "fish"}
        slot = self.expand("#meat")
        self.assertNotIn("thing:fish", slot["documentedCandidates"])
        self.assertNotIn("thing:empty", slot["documentedCandidates"])

    def test_literal_alternatives_and_quantity_contract_remain_unchanged(self):
        slot = self.expand("meat_a/2|meat_b")
        self.assertEqual(slot["documentedCandidates"], ["thing:meat_a", "thing:meat_b"])
        self.assertEqual(slot["amounts"], {"thing:meat_a": 2, "thing:meat_b": 2})

    def test_unrecognized_syntax_is_left_unresolved(self):
        slot = self.expand("meat_a@fresh")
        self.assertEqual(slot["documentedCandidates"], [])
        self.assertEqual(slot["candidateCoverage"], "unknown")


if __name__ == "__main__":
    unittest.main()
