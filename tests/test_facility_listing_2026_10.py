"""Bundled facility listing = Alberta Health "Facility and Functional Centre Definitions and Facility Listing" [October 2026]
(effective 2026/10/02). Expected values are as printed in that listing. No network, no browser.
Run: python3 -m unittest discover -s tests -p 'test_*.py' -v"""
import json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class FacilityListingOct2026(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = json.load(open(os.path.join(ROOT, 'public', 'data', 'ahcip-facilities.json'), encoding='utf-8'))
        cls.by = {(r[0], r[3]): r for r in cls.d['f']}
    def test_source(self):
        s = self.d['source']
        self.assertEqual((s['effective'], s['version']), ('2026-10-02', 'October 2026'))
        self.assertTrue(s['url'].endswith('pphs-ahcip-facility-listing-2026-10.pdf'))
        self.assertEqual(self.d['count'], len(self.d['f'])); self.assertEqual(self.d['count'], 412)
    def test_new_facility_and_fc(self):
        self.assertEqual(self.by[('924', 'C')], ['924', 'East Calgary Family Care Clnc', 'Calgary', 'C', ['FCC']])
        self.assertIn('FCC', self.by[('350', 'C')][4])
        self.assertEqual(self.d['fc']['FCC'], 'Family Care Clinic')
    def test_renamed(self):
        for k, n in {('942', 'C'): 'Stelmach Community Health Cntr', ('85', 'A'): 'Marshall Eliuk Peace River CHC',
                     ('219', 'X'): 'Marshall Eliuk Peace River CHC', ('150', 'A'): 'WestView Hosp & Cont Care Ctre',
                     ('287', 'X'): 'WestView Hosp & Cont Care Ctre'}.items():
            self.assertEqual(self.by[k][1], n)
    def test_every_fc_code_known_and_sorted(self):
        for r in self.d['f']:
            for c in r[4]: self.assertIn(c, self.d['fc'], r)
        keys = [(r[2].lower(), r[1].lower(), int(r[0])) for r in self.d['f']]
        self.assertEqual(keys, sorted(keys))
    def test_report_js_lists_every_fc_code(self):
        src = open(os.path.join(ROOT, 'public', 'js', 'report.js'), encoding='utf-8').read()
        codes = set(re.findall(r"\['([A-Z0-9/]{2,5})', '", src[src.index('const FCEN ='):src.index('const FCEN_ALL')]))
        self.assertFalse(set(self.d['fc']) - codes, 'functional centre codes missing from report.js FCEN lists')

if __name__ == '__main__': unittest.main()
