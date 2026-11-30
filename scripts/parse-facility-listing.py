#!/usr/bin/env python3
"""Parse Alberta Health 'Facility and Functional Centre Definitions and Facility Listing' text (pdftotext -layout) into
rows [no, name, city, type, [functional centres]] in listing order; page continuations merged.
Usage: parse_facility_listing.py listing.txt ref.json > rows.json   (ref.json: existing ahcip-facilities.json for the
facility-type and functional-centre code tables). Unknown code-column tokens are reported on stderr."""
import json, re, sys
txt = open(sys.argv[1], encoding='utf-8', errors='ignore').read().split('\n')
ref = json.load(open(sys.argv[2])); types, fcs = ref['types'], set(ref['fc'])
name2t = {v.lower(): k for k, v in types.items()}
CITY = re.compile(r'^\s*CITY:\s*(.+?)\s*$')
NUMCOL = re.compile(r'^(\s{8,24})(\S.*?\S)\s+(\d{1,7})(?=\s{2,}[A-Z0-9/]{2,5}\b)')
NAMEONLY = re.compile(r'^\s{8,24}([A-Za-z].{2,40}?)\s*$')
LONENUM = re.compile(r'^\s{30,}(\d{1,7})\s*$')
CODE = re.compile(r'(?<!\S)([A-Z][A-Z0-9/]{1,4})(?=\s|$)')
rows, cur, t, city, pending, unknown = [], None, None, None, None, set()
from collections import Counter
NI = Counter(len(m.group(1)) for m in map(NUMCOL.match, txt) if m).most_common(1)[0][0]   # name-column indent
ind = lambda l: len(l) - len(l.lstrip(' '))
def fc_tokens(ln):
    out = []
    for m in CODE.finditer(ln):
        if 55 <= m.start() <= 72:
            (out.append(m.group(1)) if m.group(1) in fcs else unknown.add(m.group(1)))
    return out
for ln in txt:
    s = ln.strip()
    if not s: continue
    if s.lower() in name2t: t = name2t[s.lower()]; cur = None; pending = None; continue
    m = CITY.match(ln)
    if m: city = m.group(1); cur = None; pending = None; continue
    if not (t and city): continue
    m = NUMCOL.match(ln)
    if m and abs(len(m.group(1)) - NI) <= 1 and len(m.group(1) + m.group(2)) < 60:
        cur = [m.group(3), m.group(2), city, t, []]; rows.append(cur); pending = None
        cur[4] += [c for c in fc_tokens(ln) if c not in cur[4]]; continue
    m = LONENUM.match(ln)
    if m and pending:
        cur = [m.group(1), pending, city, t, []]; rows.append(cur); pending = None; continue
    if pending is None and abs(ind(ln) - NI) <= 1 and NAMEONLY.match(ln) and not re.search(r'\d', s[:3]) and 'Facility' not in s and s != 'Name':
        pending = s; cur = None; continue
    if cur is not None:
        cur[4] += [c for c in fc_tokens(ln) if c not in cur[4]]
out, seen = [], {}
for r in rows:
    k = (r[0], r[3], r[2])
    if k in seen: seen[k][4] += [c for c in r[4] if c not in seen[k][4]]
    else: seen[k] = r; out.append(r)
if unknown: print('unknown code-column tokens:', sorted(unknown), file=sys.stderr)
json.dump(out, sys.stdout, ensure_ascii=False)
