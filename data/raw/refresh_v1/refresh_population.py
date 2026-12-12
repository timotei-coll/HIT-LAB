"""Fetch Eurostat county population; write candidate only, never modify real data."""
import argparse, csv, json, math, sys
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.parse import urlencode

BASE='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjangrp3'
# NUTS 2024: https://docs.ted.europa.eu/eforms/latest/reference/code-lists/nuts-rou-lvl3.html
CODES={}
for prefix, codes in [('RO11','BH BN CJ MM SM SJ'),('RO12','AB BV CV HR MS SB'),('RO21','BC BT IS NT SV VS'),('RO22','BR BZ CT GL TL VN'),('RO31','AG CL DB GR IL PH TR'),('RO32','B IF'),('RO41','DJ GJ MH OT VL'),('RO42','AR CS HD TM')]:
    CODES.update({prefix+str(i):c for i,c in enumerate(codes.split(),1)})
AGES=['Y_LT5']+[f'Y{i}-{i+4}' for i in range(5,90,5)]+['Y_GE90']
BANDS=['13-15','16-24','25-34','35-44','45-54','55-64','65+']

def value(d, **sel):
    idx=0
    for dim,size in zip(d['id'],d['size']):
        cat=d['dimension'][dim]['category']['index']
        if isinstance(cat,list): cat={v:i for i,v in enumerate(cat)}
        code=sel.get(dim)
        if code is None:
            if size!=1: raise ValueError(f'Unselected dimension: {dim}')
            code=next(iter(cat))
        idx=idx*size+cat[code]
    vals=d['value']; v=vals.get(str(idx)) if isinstance(vals,dict) else vals[idx]
    st=d.get('status',{}); flag=st.get(str(idx),'') if isinstance(st,dict) else (st[idx] or '' if idx<len(st) else '')
    if v is None or not isinstance(v,(int,float)) or not math.isfinite(v) or v<0 or int(v)!=v:
        raise ValueError(f'Missing or invalid population {sel}: {v}')
    return int(v),flag

def transform(d,year):
    if d.get('source')!='ESTAT' or d.get('class')!='dataset': raise ValueError('Not an ESTAT dataset')
    rows=[]; flags=[]; all_ages=0; included=0
    for geo,county in sorted(CODES.items(),key=lambda x:x[1]):
        both=0
        for sex in ['F','M']:
            raw={}
            for age in ['TOTAL']+AGES:
                n,flag=value(d,freq='A',unit='NR',age=age,sex=sex,geo=geo,time=str(year))
                raw[age]=n
                if flag: flags.append({'county':county,'sex':sex,'age':age,'flag':flag})
            if sum(raw[a] for a in AGES)!=raw['TOTAL']:
                raise ValueError(f'Age totals do not reconcile: {county} {sex}')
            a13=round(raw['Y10-14']*2/5); a15=round(raw['Y15-19']/5)
            b=[a13+a15,raw['Y15-19']-a15+raw['Y20-24']]
            b += [raw[f'Y{i}-{i+4}']+raw[f'Y{i+5}-{i+9}'] for i in (25,35,45,55)]
            b += [sum(raw[a] for a in AGES[13:])]
            excluded=raw['Y_LT5']+raw['Y5-9']+raw['Y10-14']-a13
            if sum(b)+excluded!=raw['TOTAL']: raise ValueError('Accounting failure')
            rows.extend({'county':county,'age_group':age,'sex':sex,'population':n} for age,n in zip(BANDS,b))
            both+=raw['TOTAL']; included+=sum(b)
        total,flag=value(d,freq='A',unit='NR',age='TOTAL',sex='T',geo=geo,time=str(year))
        if total!=both: raise ValueError(f'Sex totals do not reconcile: {county}')
        if flag: flags.append({'county':county,'sex':'T','age':'TOTAL','flag':flag})
        all_ages+=both
    if len(rows)!=588 or len({(r['county'],r['age_group'],r['sex']) for r in rows})!=588 or not 15_000_000<all_ages<23_000_000:
        raise ValueError('Coverage or population sanity check failed')
    rows.sort(key=lambda r:(r['county'],BANDS.index(r['age_group']),r['sex']))
    return rows,flags,all_ages,included

def main():
    p=argparse.ArgumentParser(); p.add_argument('--year',type=int,choices=[2025,2026],default=2025);p.add_argument('--input',type=Path);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    params=[('lang','EN'),('time',str(a.year)),('unit','NR'),('freq','A')]+[('geo',g) for g in CODES]
    url=BASE+'?'+urlencode(params)
    a.out.mkdir(parents=True,exist_ok=True)
    if a.input: d=json.loads(a.input.read_text(encoding='utf-8-sig'))
    else:
        with urlopen(Request(url,headers={'User-Agent':'HIT-LAB research/1.0'}),timeout=90) as r: d=json.load(r)
    (a.out/f'eurostat_population_{a.year}.json').write_text(json.dumps(d,ensure_ascii=False),encoding='utf-8')
    rows,flags,total,included=transform(d,a.year)
    with (a.out/'population_county.csv').open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=['county','age_group','sex','population']);w.writeheader();w.writerows(rows)
    meta={'year':a.year,'source':BASE,'request_url':url,'source_updated':d.get('updated'),'total_all_ages':total,'total_13_plus':included,'assumption':{'13-15':'uniform within 5-year bands','16-24':'uniform within 15-19 band'},'flags':flags,'rows':len(rows)}
    (a.out/'population_provenance.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f'PASS: {len(rows)} rows; 42 counties; year {a.year}; total all ages {total}; total 13+ {included}; {len(flags)} flagged source cells')
    print('Candidate only; review provenance and flags before copying to real.')

if __name__=='__main__':
    try: main()
    except Exception as e: print(f'FAIL: {e}; existing real files untouched',file=sys.stderr);sys.exit(1)
