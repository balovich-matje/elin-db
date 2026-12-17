import unittest

from build_ingredients import add_lessons


class AddLessonsTests(unittest.TestCase):
    def assert_bad_guild_tags(self, tags):
        alias = "skill_alias_for_test"
        database = {f"skill:{alias}": {"name": "Test skill"}, "chara:trainer": {}}
        elements = [{
            "tag": tags,
            "category": "skill",
            "categorySub": "general",
            "alias": alias,
        }]
        with self.assertRaisesRegex(ValueError, alias):
            add_lessons(database, elements)

    def test_guild_tag_without_guild_identifier_raises(self):
        self.assert_bad_guild_tags("guild")

    def test_multiple_guild_identifiers_raise(self):
        self.assert_bad_guild_tags("guild,fighter,mage")


if __name__ == "__main__":
    unittest.main()
