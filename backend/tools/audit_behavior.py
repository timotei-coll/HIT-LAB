"""Read-only validation of both CSVs and active fallback rates."""
import argparse
import csv
import itertools
from collections import Counter
from pathlib import Path
from behavior_rates import AGES, ACTIVE_AGES, SPECS, read_rates, resolve_rates, load_rates

COUNTIES = 'AB AG AR B BC BH BN BR BT BV BZ CJ CL CS CT CV DB DJ GJ GL GR HD HR IF IL IS MH MM MS NT OT PH SB SJ SM SV TL TM TR VL VN VS'.split()


def weights(path):
    totals = Counter()
    seen = set()
    with path.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != ['county','age_group','sex','population']:
            raise ValueError('Invalid population schema')
        for r in reader:
            key = r['county'], r['age_group'], r['sex']
            if key in seen:
                raise ValueError(f'Duplicate population key: {key}')
            seen.add(key)
            n = int(r['population'])
            if n < 0: raise ValueError('Negative population')
            totals[key[1]] += n
    if seen != set(itertools.product(COUNTIES, AGES, ('F','M'))):
        raise ValueError('Expected 588 exact population cells')
    active = sum(totals[a] for a in ACTIVE_AGES)
    if active <= 0: raise ValueError('Empty active population')
    print(f'Active population (16-64): {active:,}; 420 demographic cells')
    return {a: totals[a]/active for a in ACTIVE_AGES}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--data', type=Path, default=Path(__file__).resolve().parent)
    p.add_argument('--population', type=Path)
    p.add_argument('--agents', type=int, default=10000)
    a = p.parse_args()
    if a.agents <= 0: p.error('--agents must be positive')
    w = weights(a.population) if a.population else None
    for filename, (category, rate, codes) in SPECS.items():
        source = read_rates(a.data, filename)
        effective, provenance = resolve_rates(a.data, filename)
        compatible, mock = load_rates(a.data, filename, category, rate, codes)
        if compatible != effective or not mock: raise ValueError('Loader mismatch')
        observed = sum(v is not None for v in source.values())
        counts = Counter(provenance.values())
        print(f'{filename}: PASS; {len(source)} rows; {observed} proxies; {len(source)-observed} missing')
        print(f'  ACTIVE: {len(effective)} rates; {counts["survey_proxy"]} proxies; {counts["synthetic_fallback"]} synthetic fallbacks; mock={mock}')
        if w:
            for code in codes:
                n = a.agents * sum(w[g]*effective[g,code] for g in ACTIVE_AGES)
                print(f'  {code:10s}: expected {n:7.1f} / {a.agents} (scenario)')
    print('PASS: no active gaps, no inactive imputation. READ-ONLY; expected counts, not actual simulated counts.')

if __name__ == '__main__': main()
