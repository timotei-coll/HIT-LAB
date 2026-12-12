"""Build HIT LAB v1 provisional survey-based simulation parameters.
Run: python build_behavior.py [output_directory]
Uses only the standard library. See SOURCES_behavior.md before integration.
"""
from pathlib import Path
import csv
import sys
from decimal import Decimal, ROUND_HALF_UP

AGE_GROUPS = [('13-15',13,15),('16-24',16,24),('25-34',25,34),('35-44',35,44),('45-54',45,54),('55-64',55,64),('65+',65,None)]
PLATFORMS = ('spotify','youtube','tiktok','instagram')
GENRES = ('pop','trap','manele','dance','rock','populara','other')
# CPD/SNSPA 2023, p. 39: percentage who report having an account.
PLATFORM_SOURCE = {'youtube':(70,62,38,27),'tiktok':(71,38,34,12),'instagram':(77,43,24,10)}
# INSCOP 2023, PDF pp. 5-10, age strata. Hip-hop -> trap; classical -> other proxy.
GENRE_SOURCE = {'populara':(24,39,53,66),'pop_dance':(38,44,24,16),'other':(31,30,26,27),'manele':(38,32,18,4),'trap':(33,28,12,5),'rock':(21,24,16,8)}

def source_index(age):
    if age < 18: raise ValueError('adult data only')
    return 0 if age<=29 else 1 if age<=44 else 2 if age<=59 else 3

def rate(values,lo,hi):
    if values is None or (hi is not None and hi<18): return None
    if hi is None: return Decimal(values[3])/100
    # 16-24: observed source only for 18+, extrapolate ages 16-17 with same nearest adult rate.
    return sum((Decimal(values[source_index(max(a,18))]) for a in range(lo,hi+1)),Decimal(0))/Decimal(hi-lo+1)/100

def fmt(v):
    return '' if v is None else str(v.quantize(Decimal('0.0001'),rounding=ROUND_HALF_UP))

def build(out):
    out.mkdir(parents=True,exist_ok=True)
    platform=[]; genre=[]; audit=[]
    for group,lo,hi in AGE_GROUPS:
        for p in PLATFORMS:
            r=rate(PLATFORM_SOURCE.get(p),lo,hi)
            platform.append((group,p,fmt(r)))
            audit.append(('platform_usage.csv',group,p,'true' if r is not None else '', 'survey_account_proxy' if r is not None else 'missing'))
        for g in GENRES:
            if g in ('pop','dance'):
                base=rate(GENRE_SOURCE['pop_dance'],lo,hi)
                # INCFC 2023 graph 5: Romanian pop 25%, electronic/house 7%.
                # Heuristic allocation only, not a measured split or an estimate of overlap.
                r=None if base is None else base*Decimal(25 if g=='pop' else 7)/32
                method='combined_genre_split_25_to_7'
            else:
                r=rate(GENRE_SOURCE.get(g),lo,hi)
                method={'other':'classical_only_proxy','trap':'hiphop_proxy'}.get(g,'survey_age_rebin')
            genre.append((group,g,fmt(r)))
            audit.append(('genre_by_age.csv',group,g,'true' if r is not None else '',method if r is not None else 'missing'))
    for name,header,rows,expected in [('platform_usage.csv',('age_group','platform','usage_rate'),platform,28),('genre_by_age.csv',('age_group','genre','preference_rate'),genre,49)]:
        assert len(rows)==expected and len({r[:2] for r in rows})==expected
        assert all(not r[2] or 0<=Decimal(r[2])<=1 for r in rows)
        with (out/name).open('w',encoding='utf-8',newline='') as f:
            w=csv.writer(f,lineterminator='\n'); w.writerow(header); w.writerows(rows)
        with (out/name).open(encoding='utf-8',newline='') as f:
            assert list(csv.reader(f))==[list(header)]+[list(r) for r in rows]
        print(f'{name}: PASS; {expected} rows, {sum(bool(r[2]) for r in rows)} provisional values, {sum(not r[2] for r in rows)} missing')
    with (out/'behavior_assumptions.csv').open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f,lineterminator='\n'); w.writerow(('file','age_group','category','assumption','method')); w.writerows(audit)

if __name__=='__main__':
    build(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent)
