"""Bundled Alberta data reflects the SOMB effective 2026-11-16 (AHCIP bulletin Med 295; AMA Billing Corner, November 2026).
Base rates below are the values printed in those sources. No network, no browser.
Run: python3 -m unittest discover -s tests -p 'test_*.py' -v"""
import json, os, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(rel): return json.load(open(os.path.join(ROOT, 'public', 'data', rel), encoding='utf-8'))

class Somb20261116(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.codes = load('codes-AB.json'); cls.fees = load('fees-AB.json')['c']
        cls.names = {r[0] for r in cls.codes['codes']}
    def test_effective_date(self):
        self.assertEqual(self.codes['meta']['effective'], '2026-11-16')
        ab = [x for x in load('codes-index.json')['list'] if x['id'] == 'AB'][0]
        self.assertIn('2026-11-16', ab['eff'])
    def test_new_codes_present(self):
        for c in ('03.01X', '03.01Y', '03.01Z', '03.01OA', '03.05JX', '03.05JY', '03.05JZ'):
            self.assertIn(c, self.names, c); self.assertIn(c, self.fees, c)
    def test_deleted_codes_gone(self):
        for c in ('03.05JA', '03.05JC'):
            self.assertNotIn(c, self.names, c); self.assertNotIn(c, self.fees, c)
    def test_base_rates(self):
        want = {'03.01X': 78.12, '03.01Y': 115.65, '03.01Z': 136.49, '03.01OA': 68.99, '03.01LJ': 78.12, '03.01LK': 115.65,
                '03.01LL': 136.49, '03.01O': 68.99, '03.01R': 36.31, '03.05JZ': 14.97, '03.05JB': 56.17, '71.02': 464.20, '71.02A': 194.94}
        for c, v in want.items(): self.assertAlmostEqual(self.fees[c][0], v, places=2, msg=c)

if __name__ == '__main__': unittest.main()
