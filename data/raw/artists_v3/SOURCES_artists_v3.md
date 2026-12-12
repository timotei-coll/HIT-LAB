# HIT LAB — Artists V3 (collector, not a finished dataset)
Date of documentation review: 2026-12-12. Actual API response timestamps are saved in verified/cache. No live API collection succeeded in the assistant environment (DNS unavailable); only offline synthetic tests were run. No fixture rows are distributed.

## Sources and rights
- MusicBrainz artist search: https://musicbrainz.org/doc/MusicBrainz_API/Search/ArtistSearch ; https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting ; https://musicbrainz.org/doc/About/Data_License . Core identity/country data CC0. Community genre tags are supplementary CC BY-NC-SA 3.0. Attribute MusicBrainz/MetaBrainz and keep tag-derived datasets separate; do not use in commercial product or redistribute without checking NC/SA and authorization. API requests paced at >=1.15 seconds per host, cached, bounded retries; no accounts or user-level data queried.
- Wikidata P434 and P136: https://www.wikidata.org/wiki/Property:P434 ; https://www.wikidata.org/wiki/Property:P136 ; https://www.wikidata.org/wiki/Wikidata:Licensing . Structured statements CC0. Exact MBID joins only, not fuzzy names. Genre labels are not necessarily verified by a second independent source.
- ListenBrainz: https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html ; https://listenbrainz.readthedocs.io/en/latest/users/api/metadata.html ; https://listenbrainz.readthedocs.io/en/latest/users/api/statistics.html ; https://listenbrainz.org/data/ . Listen data CC0, but popularity implementation also combines counts from MLHD: https://github.com/metabrainz/listenbrainz-server/blob/master/listenbrainz/db/popularity.py ; https://musicbrainz.org/doc/MLHD%2B . Do not assume the combined data have only CC0 rights; verify applicable MLHD conditions and attribution before publication. Files marked cc0 refer to the genre source only, not a blanket license assertion for every field. Metadata tags delivered through ListenBrainz retain MusicBrainz supplementary terms.

## Scope and transformations
`country:RO` means associated country in MusicBrainz, not market share in Romania. Includes people, groups, orchestras and choirs with this association; not guaranteed currently active. Optional `--include-global` adds candidates from sitewide ListenBrainz rankings (up to 1000 per available time window, deduplicated by MBID). This is an international reference catalog, not a Romanian chart. No claim that all international entries are listened to in Romania. RO metadata has priority. Some international entries may actually be Romanian if country metadata is absent.

Exact label mappings use the included crosswalk and additional explicit aliases in the script. Wikidata wins when mapped genres agree; otherwise unique highest category vote among mapped MusicBrainz tags. Tag ties or absent evidence remain missing. Genre is a coarse modeling choice; `other` includes documented genres outside six named categories, not unknown labels. Generic hip-hop is not trap. Folk outside Romanian tradition is not `populara`. Community tags can be wrong or incomplete. No proof of individual artist accuracy is implied.

Popularity = ln(1 + reported total_user_count) / ln(1 + maximum reported total_user_count in exported subset). Uses all-time aggregate counts returned by /1/popularity/artist (may combine distinct datasets and double count overlapping listeners), not unique Romanian individuals or daily probability. No count is invented; null and nonpositive counts excluded. Each subset has its own normalization reference, stored in report.json; changing the catalog may change scores. Complete entries are unique by MBID; possible duplicate real-world entities with different MBIDs are not guaranteed resolved. Artist ID changes from QID in V2 to MusicBrainz UUID; backend must accept opaque strings. Audit contains QIDs when matched, for cross-reference.

## Usage (PowerShell from repo root)
`python .\data\raw\artists_v3\build_artists_v3.py --self-test`
`python .\data\raw\artists_v3\build_artists_v3.py --target 1000 --include-global`
The second command queries live APIs. Use the same command to resume with cached responses. Use `--out` with a new directory for a fresh snapshot; do not mix different collection dates without documenting them. The program does not modify data/real or GitHub. Default API User-Agent uses the project repository URL as contact; override `--contact` if desired.

## Output
- `verified/artists_ro_cc0_candidate.csv` and `artists_ro_all_candidate.csv`: RO-associated only, separated by genre source.
- `verified/artists_mixed_cc0_candidate.csv` and `artists_mixed_all_candidate.csv`: only with --include-global, includes international reference artists. The `all` variants include NC-SA-derived tags.
- `verified/artist_audit.csv`: evidence and missing statuses for every candidate.
- `verified/report.json`: target check per subset, row counts, source issues, genre counts, normalization denominator. Exit 2 if requested scope has < target complete rows; exit 1 if required API fails. A PASS applies to row count and nonmissing mapped fields, not legal clearance or market representativeness.
- `verified/cache/`: original API response data and collection timestamps.

Do not copy any candidate to data/real until report is reviewed, rights are confirmed, and Doby agrees to the scope and ID type. No data are fabricated to achieve the minimum. The target of 1000 complete rows is a requirement, not a verified outcome of this package.
