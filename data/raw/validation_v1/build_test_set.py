"""Build a blind benchmark from authorized weekly Romanian chart data and a release inventory."""
import argparse, csv, datetime as dt, hashlib, json, unicodedata
from collections import defaultdict, Counter
from pathlib import Path

CHART=['date','platform','rank','song_title','artist_name','genre','streams','views']
RELEASE=['song_id','title','artist_name','genre','release_date','duration']
TEST=RELEASE+['views','streams','days_since_release','is_hit']
GENRES={'','pop','trap','manele','dance','rock','populara','other'}
PLATFORMS={'spotify','youtube','tiktok','instagram'}

def rows(path, fields):
    with path.open(encoding='utf-8-sig', newline='') as f:
        r=csv.DictReader(f)
        if r.fieldnames != fields: raise ValueError(f'{path.name}: expected {fields}, got {r.fieldnames}')
        for i,x in enumerate(r,2):
            if None in x or any(v is None for v in x.values()): raise ValueError(f'{path.name}: malformed row {i}')
            yield x

def key(title,artist):
    return tuple(' '.join(unicodedata.normalize('NFKC',v).casefold().split()) for v in (title,artist))

def day(s):
    d=dt.date.fromisoformat(s)
    if s!=d.isoformat(): raise ValueError(f'Noncanonical date: {s}')
    return d

def write(path, fields, records):
    with path.open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields); w.writeheader(); w.writerows(records)

def build(a):
    if a.window<8 or a.per_class<1: raise ValueError('window >= 8; per-class >= 1')
    cutoff=day(a.as_of)
    editions=defaultdict(dict); byweek=defaultdict(set)
    for r in rows(a.charts,CHART):
        if r['platform'] not in PLATFORMS or r['genre'] not in GENRES: raise ValueError('Unknown platform or genre')
        d=day(r['date']); rank=int(r['rank'])
        if not 1<=rank<=50: raise ValueError('rank outside 1..50')
        k=key(r['song_title'],r['artist_name'])
        if not all(k): raise ValueError('Blank chart identity')
        for name in ('streams','views'):
            if r[name] and not (r[name].isascii() and r[name].isdigit()): raise ValueError(f'Invalid {name}')
        if r['platform'] != a.platform or d>cutoff: continue
        if rank in editions[d] or k in byweek[d]: raise ValueError(f'Duplicate rank or song on {d}')
        editions[d][rank]=k; byweek[d].add(k)
    if not editions: raise ValueError('No chart editions for chosen platform before cutoff')
    weekday={d.weekday() for d in editions}
    if len(weekday)!=1: raise ValueError('Use one consistent weekly chart date convention; no daily data')
    complete={d for d,v in editions.items() if set(v)==set(range(1,51))}
    seen=set(); identities=set(); valid=[]; skip=Counter()
    for r in rows(a.releases,RELEASE):
        k=key(r['title'],r['artist_name']); sid=r['song_id'].strip()
        if not sid or not all(k) or sid in seen or k in identities: raise ValueError(f'Missing/duplicate release identity: {sid}')
        seen.add(sid); identities.add(k)
        if r['genre'] not in GENRES: raise ValueError(f'Unknown genre for {sid}')
        if r['duration'] and (not r['duration'].isascii() or not r['duration'].isdigit() or int(r['duration'])<=0): raise ValueError(f'Duration must be positive integer seconds: {sid}')
        release=day(r['release_date'])
        if release<cutoff-dt.timedelta(days=730) or release>cutoff: skip['outside_730_days']+=1; continue
        # First full week after release (avoid partial release week).
        first=release+dt.timedelta(days=(next(iter(weekday))-release.weekday())%7+7)
        weeks=[first+dt.timedelta(days=7*i) for i in range(a.window)]
        if not all(d in complete for d in weeks): skip['incomplete_observation']+=1; continue
        n=sum(k in byweek[d] for d in weeks)
        # Strict non-hit group: zero or one week only, no ambiguous middle labels.
        if 2<=n<8: skip['intermediate_excluded']+=1; continue
        label=int(n>=8)
        valid.append((r,label,n,first, weeks[-1]))
    # Deterministic ordering independent of input row ordering.
    def order(x): return hashlib.sha256(f'{a.seed}|{x[0]["song_id"]}'.encode()).hexdigest()
    groups={v:sorted([x for x in valid if x[1]==v],key=order) for v in (0,1)}
    report={'platform':a.platform,'cutoff':a.as_of,'window_weeks':a.window,'complete_chart_editions':len(complete),'partial_chart_editions':len(editions)-len(complete),'eligible_hits':len(groups[1]),'eligible_nonhits':len(groups[0]),'excluded':dict(skip),'target_per_class':a.per_class,'status':'PASS' if min(map(len,groups.values()))>=a.per_class else 'BELOW_TARGET'}
    a.out.mkdir(parents=True,exist_ok=True)
    (a.out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))
    if report['status']!='PASS':
        print('No benchmark emitted. Need more complete release/weekly records; do not treat absent charts as nonhits.'); return 2
    selected=sorted(groups[0][:a.per_class]+groups[1][:a.per_class],key=order)
    blind=[]; labels=[]
    for r,label,n,first,last in selected:
        blind.append(dict(r,views='',streams='',days_since_release='0',is_hit=''))
        labels.append({'song_id':r['song_id'],'is_hit':label,'weeks_top50':n,'window_start':first.isoformat(),'window_end':last.isoformat()})
    write(a.out/'test_songs_blind.csv',TEST,blind)
    write(a.out/'labels_PRIVATE.csv',['song_id','is_hit','weeks_top50','window_start','window_end'],labels)
    print(f'PASS: {len(blind)} blind songs; labels kept separately. Do not send labels to simulation developers before predictions.'); return 0

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--charts',type=Path,required=True); p.add_argument('--releases',type=Path,required=True)
    p.add_argument('--platform',choices=sorted(PLATFORMS),required=True); p.add_argument('--as-of',required=True)
    p.add_argument('--window',type=int,default=12); p.add_argument('--per-class',type=int,default=20); p.add_argument('--seed',default='hitlab-v1')
    p.add_argument('--out',type=Path,required=True)
    a=p.parse_args()
    try: raise SystemExit(build(a))
    except (ValueError,OSError) as exc: p.exit(1,f'ERROR: {exc}\n')
