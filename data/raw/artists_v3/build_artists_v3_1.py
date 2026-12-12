"""HIT LAB artist candidate collector. Python 3.10+, requests. Read-only APIs."""
import argparse, csv, hashlib, json, math, re, sys, time, unicodedata, uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import requests

MB='https://musicbrainz.org/ws/2/artist/'
LB='https://api.listenbrainz.org/1'
WD='https://query.wikidata.org/sparql'
FIELDS=['artist_id','artist_name','genre','popularity']
CODES={'pop','trap','manele','dance','rock','populara','other'}
HOME=Path(__file__).resolve().parent

def norm(s):
    s=unicodedata.normalize('NFKD',str(s).casefold())
    return ' '.join(''.join(c for c in s if not unicodedata.combining(c)).replace('–','-').split())

def valid_id(s):
    try: return str(uuid.UUID(s))==s.lower()
    except (ValueError,TypeError,AttributeError): return False

def chunks(seq,n):
    for i in range(0,len(seq),n): yield seq[i:i+n]

def load_map():
    with (HOME/'genre_crosswalk.csv').open(encoding='utf-8-sig',newline='') as f:
        m={norm(r['source_label']):r['genre'] for r in csv.DictReader(f)}
    extras={
      'pop':'synthpop|electropop|electro pop|dance-pop|dance pop|k-pop|j-pop|c-pop|art pop|baroque pop|power pop|indie-pop|pop rock|pop punk|progressive pop|chamber pop|bedroom pop|romanian pop music|teenage pop|adult contemporary',
      'rock':'alternative|punk|grunge|indie rock|alternative-rock|post punk|new wave|shoegaze|garage rock|garage punk|hardcore punk|emo|midwest emo|noise rock|stoner rock|stoner metal|post hardcore|post-hardcore|screamo|industrial rock|industrial metal|nu metal|deathcore|math rock|mathcore|djent|melodic death metal|symphonic metal|melodic black metal|experimental rock|instrumental rock|rockabilly|aor|rock & roll|rock n roll|rock and roll|progressive rock',
      'dance':'electronic dance|edm|electro|electroclash|acid house|acid techno|minimal techno|hard techno|techno music|trance|progressive trance|psytrance|psychedelic trance|hardstyle|hardcore techno|uk garage|uk funky|future bass|disco|nu disco|euro disco|euro house|drum & bass|dnb|jungle|liquid funk|breaks|breakbeat hardcore|2-step garage|big beat|dance music|dancehall pop|dance-pop music',
      'trap':'trap music|trap (hip hop)|trap (hip-hop)|hip hop trap|latin trap|romanian trap|trap romanesc',
      'manele':'manele music|romanian manele|manea music',
      'populara':'muzica populara|romanian folk|romanian folk music|romanian traditional folk|muzica traditionala romaneasca|romanian traditional folk music',
      'other':'hip hop|hip-hop|hip hop music|rap|rap music|romanian hip hop|romanian hip-hop|gangsta rap|conscious hip hop|alternative hip hop|underground hip hop|boom bap|drill|grime|trip hop|trip-hop|rnb|r&b|contemporary r&b|neo soul|neo-soul|soul|motown|funk|jazz|bebop|cool jazz|smooth jazz|vocal jazz|acid jazz|blues|rhythm and blues|folk|folk music|indie folk|contemporary folk|traditional folk|americana|country|alt-country|bluegrass|gospel|classical|baroque|romantic music|orchestral music|chamber music|soundtrack|film music|video game music|instrumental hip hop|ambient|dark ambient|downtempo|electronica|electronic music|electronic|idm|experimental electronic|industrial music|noise music|minimalism|reggae|ska|dub|salsa|bachata|merengue|samba|bossa nova|flamenco|afrobeats|afrobeat|world music|celtic music|new age|experimental music|spoken word|a cappella|acoustic blues|gothic rock music|chanson francaise'
    }
    for code, labels in extras.items():
        for label in labels.split('|'): m.setdefault(norm(label),code)
    # Ambiguous descriptors are not genres; remove these deliberately.
    for label in ['alternative','electronic','spoken word','gothic rock music']: m.pop(label,None)
    m.update({'pop punk':'rock','dance-pop music':'pop','gothic rock music':'rock'})
    return m

MAP=load_map()

def genre_from_wd(labels):
    codes={MAP[norm(x)] for x in labels if norm(x) in MAP}
    # A specific trap genre takes precedence over a generic hip-hop label ONLY if both explicit.
    if 'trap' in codes and codes=={'trap','other'} and all(MAP.get(norm(x))!='other' or norm(x) in {'hip hop','hip-hop','hip hop music','rap','rap music','romanian hip hop','romanian hip-hop'} for x in labels): return 'trap'
    return next(iter(codes)) if len(codes)==1 else None

def genre_from_tags(tags):
    scores={}
    for t in tags:
        name=t.get('tag',t.get('name','')); code=MAP.get(norm(name)); votes=t.get('count')
        if code and isinstance(votes,int) and votes>0:
            # max avoids summing synonymous genre tags as independent votes
            scores[code]=max(scores.get(code,0),votes)
    if not scores: return None
    high=max(scores.values()); winners=[c for c,v in scores.items() if v==high]
    return winners[0] if len(winners)==1 else None

class Client:
    def __init__(self,out,contact):
        self.out=out; self.cache=out/'cache'; self.cache.mkdir(parents=True,exist_ok=True)
        self.s=requests.Session(); self.s.headers.update({'User-Agent':f'HITLAB-ArtistResearch/3.0 ({contact})','Accept':'application/json'})
        self.last={}; self.errors=[]; self.unavailable=set()
    def call(self,method,url,params=None,body=None,empty_ok=False):
        key=hashlib.sha256(json.dumps([method,url,params,body],sort_keys=True).encode()).hexdigest()
        p=self.cache/(key+'.json')
        if p.exists(): return json.loads(p.read_text(encoding='utf-8'))['response']
        host=url.split('/')[2]
        for i in range(3):
            time.sleep(max(0,1.15-(time.monotonic()-self.last.get(host,0))))
            self.last[host]=time.monotonic()
            try:
                r=self.s.request(method,url,params=params,json=body,timeout=(12,50))
                if r.status_code==204 and empty_ok: return None
                if r.status_code in {429,500,502,503,504}:
                    retry=r.headers.get('Retry-After','')
                    # Respect long server pauses; do not loop around rate limits.
                    if retry.isdigit() and int(retry)>60: raise RuntimeError(f'HTTP {r.status_code}; Retry-After {retry}s; rerun later')
                    time.sleep(max(3*2**i,int(retry) if retry.isdigit() else 0)); continue
                if r.status_code in {401,403}: raise RuntimeError(f'HTTP {r.status_code}: access denied; not bypassing')
                if r.status_code>=400: raise RuntimeError(f'HTTP {r.status_code}: {r.text[:180]}')
                data=r.json(); p.write_text(json.dumps({'url':url,'params':params,'body':body,'retrieved_at':datetime.now(timezone.utc).isoformat(),'response':data},ensure_ascii=False),encoding='utf-8'); return data
            except (requests.RequestException,ValueError) as e:
                if i==2: raise RuntimeError(f'{host}: {e}') from e
                time.sleep(2**i)
        raise RuntimeError(f'{host}: retry limit reached')
    def optional(self,*args,**kwargs):
        url=args[1]
        if url in self.unavailable: return None
        try: return self.call(*args,**kwargs)
        except RuntimeError as e:
            self.errors.append(str(e)); print('WARN:',e,flush=True)
            if any(x in str(e) for x in ('access denied','Retry-After','retry limit reached','NameResolutionError')): self.unavailable.add(url)
            return None

def write_csv(path,fields,rows):
    with path.open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore'); w.writeheader(); w.writerows(rows)

def collect_ro(c,cap):
    result={}; offset=0
    cap=min(cap,500)  # MusicBrainz indexed search window
    while offset<cap:
        data=c.call('GET',MB,{'query':'country:RO AND (type:person OR type:group OR type:orchestra OR type:choir)','fmt':'json','limit':min(100,cap-offset),'offset':offset})
        if not isinstance(data,dict) or not isinstance(data.get('artists'),list): raise RuntimeError('Unexpected MusicBrainz search response')
        batch=data['artists']
        for a in batch:
            mid=a.get('id'); name=a.get('name'); country=a.get('country')
            if valid_id(mid) and name and country=='RO':
                result[mid]={'artist_id':mid,'artist_name':name,'scope':'RO_associated','country':'RO','tags':a.get('tags',[])}
        offset+=len(batch); print(f'MusicBrainz RO: {offset}/{data.get("count","?")} examined; {len(result)} unique',flush=True)
        if len(batch)<100 or offset>=data.get('count',offset): break
    print(f'MusicBrainz search window complete: {len(result)} unique; supplementing with other sources',flush=True)
    return result

def collect_wd_seed(c,artists,seed_path):
    # Use the already-collected QIDs, not additional MusicBrainz search pages.
    if not seed_path.is_file():
        print(f'WARN: Wikidata seed file not found: {seed_path}; continuing',flush=True)
        return
    with seed_path.open(encoding='utf-8-sig',newline='') as f:
        names={r['artist_id']:r['artist_name'] for r in csv.DictReader(f)
               if re.fullmatch(r'Q[1-9][0-9]*',r.get('artist_id','')) and r.get('artist_name')}
    matches=defaultdict(set)
    for batch in chunks(list(names),80):
        values=' '.join('wd:'+qid for qid in batch)
        query='SELECT DISTINCT ?item ?mbid WHERE { VALUES ?item { '+values+' } ?item wdt:P434 ?mbid. }'
        d=c.optional('GET',WD,{'query':query,'format':'json'})
        if isinstance(d,dict):
            for b in d.get('results',{}).get('bindings',[]):
                qid=b.get('item',{}).get('value','').rsplit('/',1)[-1]
                mid=b.get('mbid',{}).get('value')
                if qid in batch and valid_id(mid): matches[qid].add(mid.lower())
    # Exclude ambiguous joins (one QID -> multiple MBIDs or vice versa).
    reverse=defaultdict(set)
    for qid,mids in matches.items():
        for mid in mids: reverse[mid].add(qid)
    before=len(artists)
    for qid,mids in matches.items():
        if len(mids)!=1: continue
        mid=next(iter(mids))
        if len(reverse[mid])!=1 or mid in artists: continue
        # Wikidata original catalog is RO-associated, but not verified MusicBrainz country RO.
        artists[mid]={'artist_id':mid,'artist_name':names[qid],
                      'scope':'wikidata_ro_reference','country':'','tags':[]}
    print(f'Wikidata seed: {len(artists)-before} additional exact-ID candidates',flush=True)

def collect_global(c,artists):
    for period in ['this_year','year','half_yearly','quarter','month','this_month','all_time','week','this_week']:
        for offset in range(0,2000,100):
            data=c.optional('GET',LB+'/stats/sitewide/artists',{'range':period,'count':100,'offset':offset},empty_ok=True)
            if not isinstance(data,dict): break
            batch=data.get('payload',{}).get('artists',[])
            if not isinstance(batch,list): break
            for a in batch:
                mid=a.get('artist_mbid'); name=a.get('artist_name')
                if valid_id(mid) and name and mid not in artists:
                    artists[mid]={'artist_id':mid,'artist_name':name,'scope':'global_reference','country':'','tags':[]}
            if len(batch)<100: break
        print(f'ListenBrainz {period}: {len(artists)} total candidates',flush=True)

def enrich(c,artists):
    ids=list(artists)
    for j,batch in enumerate(chunks(ids,100)):
        data=c.call('POST',LB+'/popularity/artist',body={'artist_mbids':batch})
        if not isinstance(data,list): raise RuntimeError('Unexpected ListenBrainz popularity response')
        for r in data:
            mid=r.get('artist_mbid')
            if mid in artists and mid in batch:
                for k in ('total_user_count','total_listen_count'):
                    v=r.get(k); artists[mid][k]=v if type(v) is int and v>=0 else None
        if j%10==0: print(f'Popularity: {min((j+1)*100,len(ids))}/{len(ids)}',flush=True)
    eligible=[mid for mid,a in artists.items() if (a.get('total_user_count') or 0)>0]
    # Wikidata first: direct identifier joins, no fuzzy name matching.
    for j,batch in enumerate(chunks(eligible,60)):
        values=' '.join(json.dumps(mid) for mid in batch)
        query='SELECT DISTINCT ?mbid ?item ?genreLabel WHERE { VALUES ?mbid { '+values+' } ?item wdt:P434 ?mbid; wdt:P136 ?genre. ?genre rdfs:label ?genreLabel. FILTER(LANG(?genreLabel)="en") }'
        d=c.optional('GET',WD,{'query':query,'format':'json'})
        if isinstance(d,dict):
            for b in d.get('results',{}).get('bindings',[]):
                mid=b.get('mbid',{}).get('value'); label=b.get('genreLabel',{}).get('value'); qid=b.get('item',{}).get('value','').rsplit('/',1)[-1]
                if mid in artists and mid in batch and label:
                    a=artists[mid]; a.setdefault('wd_labels',[]).append(label); a.setdefault('wd_ids',[]).append(qid)
        if j%10==0: print(f'Wikidata genres: {min((j+1)*60,len(eligible))}/{len(eligible)}',flush=True)
    for mid in eligible:
        a=artists[mid]; labels=a.get('wd_labels',[]); qids=set(a.get('wd_ids',[]))
        a['wd_genre']=genre_from_wd(labels) if len(qids)==1 else None
    # Community tags are supplementary, noncommercial/share-alike; retain separately.
    need=[mid for mid in eligible if not artists[mid].get('wd_genre')]
    for j,batch in enumerate(chunks(need,40)):
        d=c.optional('GET',LB+'/metadata/artist/',{'artist_mbids':','.join(batch),'inc':'tag'})
        if isinstance(d,list): rows=d
        elif isinstance(d,dict): rows=[dict(v,artist_mbid=k) for k,v in d.items() if isinstance(v,dict) and valid_id(k)]
        else: rows=[]
        for r in rows:
            mid=r.get('artist_mbid') or r.get('mbid')
            if mid not in artists or mid not in batch: continue
            a=artists[mid]; t=r.get('tag',{}); tags=t.get('artist',[]) if isinstance(t,dict) else []
            if isinstance(tags,list) and tags: a['tags']=tags
            if r.get('name'): a['artist_name']=r['name']
            if r.get('area')=='Romania' and a['scope']!='RO_associated': a['scope']='RO_associated'; a['country']='RO'
        if j%10==0: print(f'Community tags: {min((j+1)*40,len(need))}/{len(need)}',flush=True)
    return artists

def build_outputs(artists,out,target,include_global,errors):
    audit=[]; complete=[]
    for mid,a in artists.items():
        n=a.get('total_user_count'); g=a.get('wd_genre'); source='Wikidata_P136_CC0' if g else ''
        if not g:
            g=genre_from_tags(a.get('tags',[])); source='MusicBrainz_community_tags_NC_SA' if g else ''
        row={**a,'genre':g or '', 'genre_source':source,'wd_ids':'|'.join(sorted(set(a.get('wd_ids',[])))),'wd_labels':'|'.join(sorted(set(a.get('wd_labels',[])))),'tag_evidence':json.dumps(a.get('tags',[]),ensure_ascii=False),'musicbrainz_url':'https://musicbrainz.org/artist/'+mid,'listenbrainz_url':'https://listenbrainz.org/artist/'+mid+'/'}
        row['status']='complete' if g and type(n) is int and n>0 else ('missing_popularity' if not (type(n) is int and n>0) else 'missing_or_ambiguous_genre')
        audit.append(row)
        if row['status']=='complete': complete.append(row)
    # Validate normalized scores; each output subset is then normalized to its own maximum.
    max_n=max((a['total_user_count'] for a in complete),default=0)
    for a in complete: a['popularity']=f"{math.log1p(a['total_user_count'])/math.log1p(max_n):.8f}"
    complete.sort(key=lambda a:(a['scope']!='RO_associated',-a['total_user_count'],a['artist_id']))
    assert len({a['artist_id'] for a in complete})==len(complete)
    assert all(a['genre'] in CODES and 0<float(a['popularity'])<=1 for a in complete)
    af=['artist_id','artist_name','scope','country','genre','genre_source','total_user_count','total_listen_count','wd_ids','wd_labels','tag_evidence','musicbrainz_url','listenbrainz_url','status']
    write_csv(out/'artist_audit.csv',af,audit)
    subsets={'ro_cc0':[a for a in complete if a['scope']=='RO_associated' and a['genre_source']=='Wikidata_P136_CC0'], 'ro_all':[a for a in complete if a['scope']=='RO_associated']}
    if include_global: subsets.update({'mixed_cc0':[a for a in complete if a['genre_source']=='Wikidata_P136_CC0'],'mixed_all':complete})
    summary={'target':target,'overall_max_reported_listeners':max_n,'candidate_count':len(audit),'statuses':dict(Counter(a['status'] for a in audit)),'errors':errors,'subsets':{}}
    for name,rows in subsets.items():
        local_max=max((r['total_user_count'] for r in rows),default=0)
        filename=f'artists_{name}_candidate.csv'; write_csv(out/filename,FIELDS,[dict(r,popularity=f"{math.log1p(r['total_user_count'])/math.log1p(local_max):.8f}") for r in rows])
        summary['subsets'][name]={'rows':len(rows),'normalization_max_reported_listeners':local_max,'ro_associated':sum(a['scope']=='RO_associated' for a in rows),'global_reference':sum(a['scope']=='global_reference' for a in rows),'wikidata_ro_reference':sum(a['scope']=='wikidata_ro_reference' for a in rows),'genres':dict(Counter(a['genre'] for a in rows)),'status':'PASS' if len(rows)>=target else 'BELOW_TARGET','file':filename}
        print(f"{name}: {len(rows)} complete; {'PASS' if len(rows)>=target else 'BELOW_TARGET'}",flush=True)
    (out/'report.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    return summary

def self_test():
    import tempfile
    class MockSearch:
        def __init__(self): self.offsets=[]
        def call(self,method,url,params):
            offset=params['offset']; limit=params['limit']; self.offsets.append(offset)
            assert offset+limit<=500
            return {'count':3835,'artists':[{'id':str(uuid.UUID(int=i+1)),'name':f'FIXTURE {i}','country':'RO'} for i in range(offset,offset+limit)]}
    mock=MockSearch()
    assert len(collect_ro(mock,10000))==500 and mock.offsets==[0,100,200,300,400]

    assert genre_from_wd(['hip hop'])=='other'
    assert genre_from_wd(['hip hop','trap music'])=='trap'
    assert genre_from_wd(['pop music','rock music']) is None
    assert genre_from_tags([{'tag':'pop','count':3},{'tag':'rock','count':3}]) is None
    assert genre_from_tags([{'tag':'pop','count':3},{'tag':'rock','count':2}])=='pop'
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp); data={}
        for i in range(1200):
            mid=str(uuid.UUID(int=i+1)); data[mid]={'artist_id':mid,'artist_name':f'FIXTURE {i}','scope':'RO_associated' if i<200 else 'global_reference','total_user_count':i+1,'total_listen_count':i+5,'wd_genre':'pop' if i<1050 else None,'tags':[{'name':'rock','count':2}]}
        s=build_outputs(data,p,1000,True,[])
        assert s['subsets']['mixed_cc0']['rows']==1050 and s['subsets']['mixed_all']['rows']==1200
        assert s['subsets']['ro_all']['status']=='BELOW_TARGET'
        assert not (p/'artists.csv').exists()
    print('SELF-TEST PASS: synthetic fixtures only; no real data generated')

def main():
    p=argparse.ArgumentParser(); p.add_argument('--out',type=Path,default=HOME/'verified'); p.add_argument('--target',type=int,default=1000); p.add_argument('--ro-cap',type=int,default=10000); p.add_argument('--include-global',action='store_true'); p.add_argument('--contact',default='https://github.com/timotei-coll/HIT-LAB'); p.add_argument('--self-test',action='store_true'); args=p.parse_args()
    if args.self_test: self_test(); return 0
    if args.target<1000: p.error('Target must be at least 1000')
    args.out.mkdir(parents=True,exist_ok=True); c=Client(args.out,args.contact)
    try:
        artists=collect_ro(c,args.ro_cap)
        if args.include_global: collect_wd_seed(c,artists,HOME.parent/'music_v1'/'artists.csv')
        if args.include_global: collect_global(c,artists)
        if not artists: raise RuntimeError('No valid artist identifiers collected')
        enrich(c,artists); s=build_outputs(artists,args.out,args.target,args.include_global,c.errors)
        key='mixed_all' if args.include_global else 'ro_all'
        print('CANDIDATES ONLY; inspect report.json and licenses before copying to real.',flush=True)
        return 0 if s['subsets'][key]['status']=='PASS' else 2
    except (RuntimeError,KeyboardInterrupt) as e:
        print('INCOMPLETE:',e,'; cached successful responses retained. Review the error before rerunning.',file=sys.stderr); return 1
if __name__=='__main__': sys.exit(main())
