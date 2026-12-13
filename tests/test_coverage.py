import os
import unittest
from pathlib import Path
import build_ingredients as b


class CoverageTest(unittest.TestCase):
    def test_accounting(self):
        self.assertTrue(hasattr(b, 'coverage_report'))
        root = Path(os.environ['ELIN_SNAPSHOT_DIR']) if os.getenv('ELIN_SNAPSHOT_DIR') else None
        fixture = b.build(root)
        report = b.coverage_report(fixture, root)
        self.assertEqual(report['build'], b.BUILD)
        self.assertEqual(set(report['tables']), set(b.HASHES))
        for table, records in report['tables'].items():
            self.assertEqual(len(records), len({r['id'] for r in records}))
            for record in records:
                self.assertIn(record['state'], ('published','missing','excluded'))
                if record['state'] == 'published':
                    self.assertIn(record['page'], fixture['database'])
                elif record['state'] == 'excluded':
                    self.assertTrue(record['reason'])
        self.assertEqual(sum(r['state']=='published' for rows in report['tables'].values() for r in rows),sum(not e.get('seedOf') for e in fixture['database'].values()))
        self.assertEqual(sum(bool(e.get('seedOf')) for e in fixture['database'].values()),65)
