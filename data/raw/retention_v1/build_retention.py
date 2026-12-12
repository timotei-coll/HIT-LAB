"""Aggregate the published Deezer Ex2Vec dataset; no user-level exports."""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path
from statistics import median, mean

EXPECTED_MD5 = '5e9b3929b3451cbc9b947bcefb8c9020'

def build(source, out):
    checksum = hashlib.md5(source.read_bytes()).hexdigest()
    if checksum != EXPECTED_MD5:
        raise ValueError('Input checksum differs from published Deezer file')
    items = defaultdict(lambda: [0, 0])
    n = good = 0
    with source.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != ['userId','itemId','timestamp','y']:
            raise ValueError('Unexpected schema')
        for row in reader:
            i, t, y = int(row['itemId']), int(row['timestamp']), int(row['y'])
            if i < 0 or t < 0 or y not in (0,1):
                raise ValueError('Invalid event')
            items[i][0] += 1
            items[i][1] += y
            n += 1
            good += y
    if not n or sum(v[0] for v in items.values()) != n or sum(v[1] for v in items.values()) != good:
        raise ValueError('Aggregation failed')
    out.mkdir(parents=True, exist_ok=True)
    with (out/'retention_by_song.csv').open('w', encoding='utf-8', newline='') as f:
        w=csv.writer(f)
        w.writerow(['song_id','listening_events','over_80_count','at_most_80_count','over_80_rate'])
        for i,(total,success) in sorted(items.items()):
            w.writerow([f'deezer_ex2vec_{i}',total,success,total-success,f'{success/total:.10f}'])
    summary={'source_doi':'10.5281/zenodo.8316236','source_md5':checksum,'source_publication_year':2023,'events':n,'songs':len(items),'over_80_count':good,'at_most_80_count':n-good,'over_80_rate':good/n,'at_most_80_rate':1-good/n,'song_rate_unweighted_mean':mean(s/t for t,s in items.values()),'song_rate_median':median(s/t for t,s in items.values()),'minimum_events_per_song':min(t for t,s in items.values()),'maximum_events_per_song':max(t for t,s in items.values()),'status':'PASS','attention_peaks_available':False}
    (out/'retention_summary.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(summary,indent=2))

if __name__ == '__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('--out',type=Path,default=Path(__file__).parent)
    a=p.parse_args()
    build(a.source,a.out)
