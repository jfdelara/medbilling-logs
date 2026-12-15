#!/usr/bin/env python3
"""Medibrisa rule 7: write the "Clinical Resources" list at the top of the Resources tab (public/index.html) from the
shared clinical-resources.json (same sections, same order). Links only: name, address and one small access label.
An item marked verify: true ships only once its exact address has been confirmed (CONFIRMED below: id -> the address
that was confirmed and where); otherwise it is left out and named in this script's output, never shown with a guess.
Usage: python3 scripts/build-clinical-resources.py [--check]     (--check: exit 1 if index.html is out of date)
"""
import html, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST, PAGE = os.path.join(ROOT, 'clinical-resources.json'), os.path.join(ROOT, 'public', 'index.html')
START, END = '<!-- clinical-resources:start (scripts/build-clinical-resources.py; do not edit by hand) -->', '<!-- clinical-resources:end -->'
LABEL = {'open': 'Free', 'subscription': 'Your subscription', 'ahs-staff': 'AHS staff sign-in'}
# Confirmed 14 Dec 2026. If the shared list changes an address, its entry stops matching and the item waits again.
CONFIRMED = {
    'ahs-clinical-guidance': 'https://www.albertahealthservices.ca/info/Page1730.aspx',   # AHS "Policies & Guidelines" page
    'lippincott-advisor': 'https://advisor.lww.com',                                      # acalibrary.libanswers.com/faq/199986
    'lippincott-procedures': 'https://procedures.lww.com',                                # acalibrary.libanswers.com/faq/199986
    'apl-acute-stat-list': 'https://albertahealthservices.ca/assets/wf/lab/if-lab-hp-bulletin-2026-04-27-new-provincial-stat-list-for-acute-care-facilities.pdf',
}

def build(data):
    e, out, held = html.escape, [], []
    for s in data['sections']:
        rows = []
        for i in s['items']:
            if not i['url'].startswith('https://'): sys.exit('not https: ' + i['id'])
            if i.get('verify') and CONFIRMED.get(i['id']) != i['url']: held.append(i['name']); continue
            rows.append(f'<li data-cr="{e(i["id"])}"><a href="{e(i["url"])}" target="_blank" rel="noopener noreferrer external" referrerpolicy="no-referrer">{e(i["name"])}</a> <span class="cracc">{LABEL[i["access"]]}</span></li>')
        if rows: out.append(f'    <details class="card res fold crsec"><summary><h3>{e(s["title"])}</h3></summary><ul>{"".join(rows)}</ul></details>')
    head = '    <h2 class="crh" id="crListT">Clinical Resources</h2>\n'
    return START + '\n' + head + '\n'.join(out) + '\n    <h2 class="crh">Billing and practice</h2>\n    ' + END, held

def main():
    block, held = build(json.load(open(LIST, encoding='utf-8')))
    page = open(PAGE, encoding='utf-8').read()
    if page.count(START) != 1 or page.count(END) != 1: sys.exit('markers missing in public/index.html')
    a, b = page.index(START), page.index(END) + len(END)
    new = page[:a] + block + page[b:]
    if '--check' in sys.argv:
        if new != page: sys.exit('public/index.html is out of date: run python3 scripts/build-clinical-resources.py')
    elif new != page: open(PAGE, 'w', encoding='utf-8').write(new)
    print('Clinical Resources OK. Left out until the address is confirmed: ' + ('; '.join(held) or 'none'))

if __name__ == '__main__': main()
