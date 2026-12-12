# HIT-LAB — Data audit

Audit date: 2026-12-12. Scope: six local files in `data/real/`, as reported by terminal checks supplied by the team. This is a technical audit of the reported results, not an independent rerun or a certification of predictive validity or redistribution rights.

## Dataset inventory and provenance

| File (data/real/) | Rows/features | Identical source under data/raw/ (SHA-256 comparison) | Git tracked |
|---|---:|---|---|
| artists.csv | 1,000 | artists_v3/verified/artists_mixed_cc0_candidate.csv | Yes |
| counties.csv | 42 | doby_v1/counties.csv | Yes |
| localities.csv | 13,175 | localities_v3/localities.csv | No |
| music_listening_by_age.csv | 7 | doby_v1/music_listening_by_age.csv | Yes |
| population_county.csv | 588 | refresh_v1/verified/population_county.csv | Yes |
| romania_counties.geojson | 42 | geography_v1/romania_counties.geojson (also localities_v1/romania_counties.geojson) | No |

## Technical checks

All five CSVs parsed successfully, with no malformed rows, duplicate headers or exact duplicate rows. Primary keys and demographic composite keys passed the reported uniqueness checks. All 17 checks in the subsequent statistical/relational script passed. County codes match across relevant datasets; the demographic grid contains all 42 × 7 × 2 combinations. Population values are nonnegative integers. Artist scores and observed listening rates lie in [0,1]. Coordinate bounds passed; no duplicate locality coordinate pairs were reported. GeoJSON has 42 distinct county codes and Polygon/MultiPolygon geometries. Earlier geographic provenance reports ring closure and coordinate checks, but not full topology certification.

## Artist catalog

2,455 candidates: 1,672 complete, 542 missing or ambiguous genre, 241 missing popularity. Selected mixed catalog: 133 RO-associated, 717 global references, 150 Wikidata RO references (source categories, not nationality claims). Genre counts: pop 174, dance 65, rock 443, other 271, manele 6, populara 14, trap 27. Popularity range: 0.05337263–1.0; normalization maximum reported listeners: 436,672. This is a nonrepresentative mixed catalog, not a Romanian market sample. Popularity is a relative global proxy, not Romanian listening probability. CC0 in the candidate filename does not establish licensing of every field.

## Population and listening

Population source: Eurostat `demo_r_pjangrp3`, reference year 2025, reported source update 2026-12-10. Total all ages: 19,043,151; age 13+: 16,518,273; age 16–64: 12,019,348. Age 13–15 and 16–24 use uniform within-band allocation; official source estimate flags (`e`) are separate from these modeling assumptions. Female 13+: 8,525,237; male 13+: 7,993,036.

Music listening source: Eurostat `isoc_ci_ac_i`, 2024. Five of seven age groups have observed rates; ages 13–15 and 65+ are missing and must not silently become zero or invented observations. The weighted 16–64 scenario rate using 2025 population is 0.472411, or approximately 4,724 per 10,000 agents with that demographic composition. It refers to the source survey measure, not daily listening, unique platform users, or an observed simulator outcome.

## Geography

Locality population reference: RPL 2021. Of 13,596 source localities, 13,156 passed the earlier map-ready screening and 19 were added in v3, yielding 13,175 (96.90% of inventory); 421 remain excluded. All 42 county codes have points; Bucharest has six sectors. Final included population sum: 18,734,336, equivalent to approximately 98.32% of the national census total of 19,053,815, assuming the source populations are comparable and nonoverlapping. The 19 additions account for 2,765,566 residents. The patch report states only new points were screened, with previous points unchanged. County membership is not proof of exact settlement location or sector boundary membership.

County polygons: World Bank / geoBoundaries gbOpen, ROU-ADM1-60013409, represented year 2017, declared CC BY 4.0, WGS84. Simplified source geometry preserved; county properties and identifiers added and ordering changed. County seat coordinates are not centroids; Bucharest and Ilfov may share a seat coordinate. Geography and demographic years differ.

## Publication and attribution

- Eurostat population and music listening: retain attribution, reference years, transformation details and applicable exceptions. Source links: https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjangrp3 and https://doi.org/10.2908/ISOC_CI_AC_I .
- Polygons: retain World Bank / geoBoundaries attribution, source https://www.geoboundaries.org/api/current/gbOpen/ROU/ADM1/ , license https://creativecommons.org/licenses/by/4.0/ and modification notice above.
- Localities: original coordinates and upstream census reuse conditions require confirmation; GeoNames patch attribution must be retained. Do not newly publish the combined CSV until cleared.
- Artists: MusicBrainz/Wikidata and ListenBrainz popularity provenance require field-level review, especially the upstream popularity inputs. Do not treat the whole catalog as CC0.
- County seats: PCGN source reuse conditions require confirmation.
- Existing tracked raw retention outputs and other data should receive their own attribution/reuse review; this report does not certify every raw file. No blanket `git add .` is recommended.

## Repository and conclusion

Reported branch: `matei-data`; HEAD and local remote-tracking ref `origin/matei-data` both at `4c032e8`. This does not independently verify the live remote or repository visibility. Technical checks planned for the six files: PASS, with documented limitations. Public redistribution: conditional/pending for some datasets, including already tracked files. Backend integration and predictive validation were not tested by this audit. No source dataset was altered during the reported audit. Sources and detailed methodology are maintained in `data/raw/SOURCES.md` and the per-dataset documentation; ensure referenced documents are actually included when publishing the audit.
