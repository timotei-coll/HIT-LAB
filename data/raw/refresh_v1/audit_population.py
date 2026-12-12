"""Read-only comparison of current and candidate population files. Python stdlib."""
import argparse
import csv
import math
from pathlib import Path
from collections import Counter

AGES = ('13-15','16-24','25-34','35-44','45-54','55-64','65+')
COUNTIES = 'AB AG AR B BC BH BN BR BT BV BZ CJ CL CS CT CV DB DJ GJ GL GR HD HR IF IL IS MH MM MS NT OT PH SB SJ SM SV TL TM TR VL VN VS'.split()
EXPECTED = {(c,a,s) for c in COUNTIES for a in AGES for s in ('F','M')}

def read_csv(path, columns):
    with path.open(encoding='utf-8-sig', newline='') as f:
        rd = csv.DictReader(f)
        if rd.fieldnames != columns:
            raise ValueError(f'{path}: wrong columns {rd.fieldnames}')
        rows = list(rd)
        if any(None in r or None in r.values() for r in rows):
            raise ValueError(f'{path}: invalid row length')
        return rows

def population(path):
    rows = read_csv(path, ['county','age_group','sex','population'])
    cells = {}
    for r in rows:
        k = (r['county'], r['age_group'], r['sex'])
        if k not in EXPECTED or k in cells:
            raise ValueError(f'{path}: invalid or duplicate key {k}')
        n = r['population']
        if not n.isascii() or not n.isdecimal():
            raise ValueError(f'{path}: invalid population for {k}: {n!r}')
        cells[k] = int(n)
    if set(cells) != EXPECTED:
        raise ValueError(f'{path}: missing {len(EXPECTED-set(cells))} combinations')
    if sum(cells.values()) <= 0:
        raise ValueError(f'{path}: nonpositive total')
    return cells

def listening(path):
    rows = read_csv(path, ['age_group','share_listening_online','year','source','assumption'])
    rates = {}
    for r in rows:
        a = r['age_group']
        if a not in AGES or a in rates:
            raise ValueError(f'{path}: bad or duplicate age group: {a}')
        v = float(r['share_listening_online']) if r['share_listening_online'].strip() else None
        if v is not None and (not math.isfinite(v) or not 0 <= v <= 1):
            raise ValueError(f'{path}: invalid rate for {a}')
        rates[a] = v
    if set(rates) != set(AGES):
        raise ValueError(f'{path}: missing age groups')
    return rates

def by_age(cells):
    result=Counter()
    for (_,a,_),n in cells.items(): result[a]+=n
    return result

def metrics(cells, rates, agents):
    age=by_age(cells); total=sum(age.values())
    known=sum(age[a]*rates[a] for a in AGES if rates[a] is not None)/total*agents
    missing=sum(age[a] for a in AGES if rates[a] is None)/total*agents
    return known,missing

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--current',type=Path,required=True)
    p.add_argument('--candidate',type=Path)
    p.add_argument('--listening',type=Path,required=True)
    p.add_argument('--agents',type=int,default=10000)
    a=p.parse_args()
    if a.agents<=0: p.error('--agents must be positive')
    old=population(a.current); rates=listening(a.listening)
    new=population(a.candidate) if a.candidate else None
    old_age=by_age(old); old_total=sum(old_age.values())
    new_age=by_age(new) if new is not None else None
    new_total=sum(new_age.values()) if new_age is not None else None
    print('PASS: current population 588 unique cells; listening 7 unique groups')
    if new is not None: print('PASS: candidate population 588 unique cells')
    print(f'Current population in API age groups: {old_total:,}')
    if new is not None: print(f'Candidate population in API age groups: {new_total:,}; change {(new_total/old_total-1)*100:+.2f}%')
    print('Age    current agents    candidate agents    online rate')
    for g in AGES:
        old_n=old_age[g]/old_total*a.agents
        new_n=f'{new_age[g]/new_total*a.agents:16.1f}' if new_age is not None else '             n/a'
        rate='missing' if rates[g] is None else f'{rates[g]:.2%}'
        print(f'{g:5} {old_n:14.1f} {new_n}    {rate}')
    for label,cells in [('current',old),('candidate',new)]:
        if cells is None: continue
        known,missing=metrics(cells,rates,a.agents)
        print(f'{label}: expected online from measured groups = {known:.1f}; agents with missing rates = {missing:.1f}')
        print(f'{label}: theoretical range with unknown rates 0..1 = [{known:.1f}, {known+missing:.1f}]')
        print(f'{label}: scenario only (all missing rates = 0.5) = {known+0.5*missing:.1f}')
    print('READ-ONLY: no files changed. Expected values, not actual simulation results.')

if __name__=='__main__':
    try: main()
    except (OSError,ValueError) as e: raise SystemExit(f'FAIL: {e}')
