import argparse, csv, gzip, hashlib, json, datetime as dt
from pathlib import Path
from collections import Counter

EXPECTED = {2025:'3734d62c5a74813efa8afedebd9cc91b',2026:'24a08b2096a445dece92eda5235a52a3'}
RAW = 'cc,week_end,rank,prev_rank,weeks_on_chart,views,key,title,artists,release_date'.split(',')
SCHEMA = 'date,platform,rank,song_title,artist_name,genre,streams,views'.split(',')
def require(ok,msg):
    if not ok: raise ValueError(msg)
def write(path, fields, rows):
    with path.open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
def build(source,out):
    out.mkdir(parents=True,exist_ok=True)
    raw=[]; hashes={}
    for year,expected in EXPECTED.items():
        path=source/f'youtube_top100_positions_{year}.csv.gz'
        digest=hashlib.md5(path.read_bytes()).hexdigest()
        require(digest==expected,f'checksum mismatch: {path.name}')
        hashes[path.name]=digest
        with gzip.open(path,'rt',encoding='utf-8-sig',newline='') as f:
            reader=csv.DictReader(f);require(reader.fieldnames==RAW,'unexpected schema')
            raw.extend(r for r in reader if r['cc']=='ro')
    raw.sort(key=lambda r:(r['week_end'],int(r['rank']))) # stable; ties retain source order
    counts=Counter(r['week_end'] for r in raw)
    dates=sorted(dt.date.fromisoformat(d) for d in counts)
    require(len(dates)==94 and all((b-a).days==7 for a,b in zip(dates,dates[1:])),'nonconsecutive weeks')
    require(all(v==100 for v in counts.values()),'incomplete raw chart')
    top=[r for r in raw if 1<=int(r['rank'])<=50]
    seen_rank=set();seen_song=set();clean=[];excluded=[];accepted=[]
    for r in top:
        date=r['week_end']; rank=int(r['rank']); k=(date,r['key']); p=(date,rank)
        require(bool(r['key'] and r['title'] and r['artists']),'missing identity')
        if k in seen_song or p in seen_rank:
            excluded.append(dict(r,reason='duplicate_song_week' if k in seen_song else 'tied_rank_conflicts_with_unique_rank_schema'))
            continue
        seen_song.add(k);seen_rank.add(p);accepted.append(r)
        v=float(r['views']);require(v>=0 and v.is_integer(),'invalid views')
        clean.append(dict(date=date,platform='youtube',rank=rank,song_title=r['title'],artist_name=r['artists'],genre='',streams='',views=int(v)))
    write(out/'charts_ro.csv',SCHEMA,clean)
    write(out/'charts_ro_source_top100.csv',RAW,raw)
    write(out/'charts_ro_provenance.csv',RAW,accepted)
    write(out/'charts_ro_exclusions.csv',RAW+['reason'],excluded)
    # Audit the serialized CSV, not only the in-memory rows.
    with (out/'charts_ro.csv').open(encoding='utf-8',newline='') as f:
        rd=csv.DictReader(f);require(rd.fieldnames==SCHEMA,'wrong output schema');check=list(rd)
    require(len(check)==len(clean) and len({(r['date'],r['platform'],r['rank']) for r in check})==len(check),'output duplicate')
    require(all(r['views'].isdigit() and 1<=int(r['rank'])<=50 and not r['genre'] and not r['streams'] for r in check),'invalid output')
    weeks=Counter(r['date'] for r in check)
    report={'source_md5':hashes,'country':'RO','platform':'youtube','start':dates[0].isoformat(),'end':dates[-1].isoformat(),'weeks':len(weeks),'raw_top100_rows':len(raw),'raw_top50_rows':len(top),'rows':len(check),'distinct_source_song_keys':len({r['key'] for r in accepted}),'complete_top50_weeks':sum(n==50 for n in weeks.values()),'incomplete_weeks':{d:n for d,n in weeks.items() if n!=50},'excluded':len(excluded),'exclusion_reasons':dict(Counter(r['reason'] for r in excluded)),'rows_by_year':dict(Counter(r['date'][:4] for r in check)),'genre_missing':len(check),'streams_missing':len(check),'views_missing':sum(not r['views'] for r in check),'status':'structural pass; reuse permissions not verified'}
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();build(a.source,a.out)
