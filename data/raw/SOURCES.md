# HIT-LAB — Registrul central al surselor și provenienței

Data centralizării: 2026-12-12. Domeniu: `data/raw/`. Acest registru sintetizează documentația locală furnizată (32 fișiere SOURCES*.md); nu certifică licențele, conținutul CSV-urilor sau integrarea în backend. Căile de mai jos sunt relative la `data/raw/`. Versiunile enumerate sunt cele documentate, nu o aprobare de producție. Toate documentele individuale rămân neschimbate.

## Registru pe componente

| Componentă | Documentație locală | Sursă principală | Statut și condiții |
|---|---|---|---|
| Populație RPL 2021 | SOURCES.md (secțiunea istorică de mai jos); [doby_v1/SOURCES_doby_v1.md](doby_v1/SOURCES_doby_v1.md) | INS RPL 2021, tabel 1.02; PCGN 2025 | Reutilizare INS/PCGN de confirmat; reconstrucție validată intern, două grupe de vârstă estimate. |
| Populație 2025 | [refresh_v1/SOURCES_refresh_2026-12-12.md](refresh_v1/SOURCES_refresh_2026-12-12.md) | Eurostat demo_r_pjangrp3; INS POP105A | Candidat: inventarul arată CSV și JSON în refresh_v1/verified, dar documentul precedă colectarea. Verificați raportul, totalurile, flagurile și politica Eurostat. |
| Ascultare online | [doby_v1/SOURCES_music_listening.md](doby_v1/SOURCES_music_listening.md) | Eurostat ISOC_CI_AC_I, 2024 | Cinci observații, două lipsuri; activitate în ultimele trei luni, nu probabilitate zilnică. Politica Eurostat de verificat. |
| Audiență generală | [music_audience_v1/SOURCES_music_audience.md](music_audience_v1/SOURCES_music_audience.md) | INCFC, Barometrul 2025, DOI 10.61789/bcc.25 | 96% din sondajul adulților; cota 9.600/10.000 este scenariu, nu validare. Reutilizare de confirmat. |
| Platforme și genuri | [behavior_v3/SOURCES_behavior_v3.md](behavior_v3/SOURCES_behavior_v3.md); [behavior_v3/SOURCES_behavior.md](behavior_v3/SOURCES_behavior.md); [behavior_v3/SOURCES_behavior_update.md](behavior_v3/SOURCES_behavior_update.md); [SOURCES_platform_usage.md](SOURCES_platform_usage.md) | CPD/SNSPA 2023, INSCOP 2023, INCFC; DSA și NapoleonCat (referințe separate) | Proxy-uri, drepturi neconfirmate pentru sondaje; Spotify 0,5 este fallback sintetic. DSA/NapoleonCat: CC BY 4.0 declarată, numitori diferiți. |
| Artiști | [artists_v3/SOURCES_artists_v3.md](artists_v3/SOURCES_artists_v3.md); [artists_v3/SOURCES_artists_v3_1_update.md](artists_v3/SOURCES_artists_v3_1_update.md); [artists_v2/SOURCES_artists_v2.md](artists_v2/SOURCES_artists_v2.md); [music_v1/SOURCES_music_charts.md](music_v1/SOURCES_music_charts.md) | MusicBrainz, Wikidata, ListenBrainz/MLHD | CC0 pentru anumite câmpuri; taguri MusicBrainz CC BY-NC-SA 3.0; drepturile popularității combinate neclarificate. Verificați report.json; variantele cc0 nu certifică toate câmpurile. |
| Limite județene | [geography_v1/SOURCES_geo.md](geography_v1/SOURCES_geo.md) | World Bank / geoBoundaries, ROU-ADM1-60013409 (2017) | CC BY 4.0 declarată; atribuire ambelor surse. Geometrie simplificată, nu cadastrală. |
| Localități | [localities_v3/SOURCES_localities_v2.md](localities_v3/SOURCES_localities_v2.md); [localities_v3/SOURCES_localities_patch.md](localities_v3/SOURCES_localities_patch.md); [localities_v1/SOURCES_localities.md](localities_v1/SOURCES_localities.md); [localities_v2/SOURCES_localities.md](localities_v2/SOURCES_localities.md); [localities_patch_v1/SOURCES_localities_patch.md](localities_patch_v1/SOURCES_localities_patch.md) | INS RPL 2021 tabel 1.22; Dorin Spoaller; GeoNames | CC BY 4.0 declarată pentru prelucrare și GeoNames; licența coordonatelor inițiale neconfirmată. Verificați raportul v3, acoperirea și excluderile. |
| Clasamente România | [charts_ro_v2/SOURCES_charts_ro.md](charts_ro_v2/SOURCES_charts_ro.md); [SOURCES_charts_ro.md](SOURCES_charts_ro.md) | Artıktay 2026, Zenodo DOI 10.5281/zenodo.23645386 | 4.697 rânduri / 94 săptămâni / 599 ID-uri; CC BY 4.0 declarată pentru arhivă, MIT pentru codul autorului; drepturi platforme și AI neconfirmate. Candidat intern. |
| Piață și skip | [market_actual/SOURCES_market_actual.md](market_actual/SOURCES_market_actual.md); [market_v1/SOURCES_market.md](market_v1/SOURCES_market.md) | Kworb, Billboard via Wikipedia, ListenBrainz, Lamere 2014, Montecchio et al. 2020 | Clasamente: drepturi neconfirmate; ListenBrainz CC0 pentru datele de ascultare; articol PLOS CC BY. Referințe distincte, nu calibrare națională. |
| Retenție | [retention_v1/SOURCES_retention.md](retention_v1/SOURCES_retention.md) | Deezer Research Ex2Vec, DOI 10.5281/zenodo.8316236 | CC BY 4.0 declarată; 879 itemi, 1.583.815 evenimente; prag peste 80%, nu skip sau curbă pe secunde. |
| Rețea | [network_v1/SOURCES_network_v2.md](network_v1/SOURCES_network_v2.md) | Pew, Bailey et al., Völker, Selfhout et al.; parametri ai echipei | Ponderi și grade ipotetice, nu observații românești; confirmați numărarea muchiilor și testele backend. |
| Piese de test Doby | [doby_test_songs_v1/SOURCES_test_songs.md](doby_test_songs_v1/SOURCES_test_songs.md) | Arhiva Artıktay; Apple Music; Kworb | 40 candidați (14/13/13), selecție condiționată de Top 100; drepturi neconfirmate. Nu este test blind independent. |
| Comportament Doby | [doby_music_behavior_v2/SOURCES_music_behavior.md](doby_music_behavior_v2/SOURCES_music_behavior.md) | Lamere; Montecchio; Deezer; Park et al.; YouTube Analytics | Repere agregate; share proxy extern, nu probabilitate individuală. Articole CC BY unde indicat; drepturi Lamere neconfirmate. |
| Protocol validare | [validation_v1/SOURCES_validation.md](validation_v1/SOURCES_validation.md) | Media Forest, Zenodo, ListenBrainz, YouTube | Instrumente și șabloane goale; benchmark propus de 12 săptămâni diferit de selecția Doby de 8 săptămâni. Nu combinați etichetele. |


## Reguli de utilizare și audit final

- Păstrați atribuirea, versiunile, linkurile originale, datele de referință, transformările și checksum-urile documentate. CC BY implică respectarea condițiilor de atribuire și indicarea modificărilor; o licență a arhivei nu dovedește drepturile asupra tuturor datelor subiacente.
- Nu publicați sau integrați automat sursele marcate neconfirmate. Verificarea structurală nu este autorizare de reutilizare, nici validare predictivă.
- Separați observațiile, reconstrucțiile, proxy-urile și parametrii sintetici. Lipsă nu înseamnă zero. Nu prezentați datele istorice drept măsurători din 2026.
- Documentele istorice menționează 13+; contractul behavior_v3 descrie generatorul de atunci ca 16–64. Confirmați implementarea actuală înainte de raportarea populației modelate și a numitorilor.
- Înainte de push verificați versiunile efectiv utilizate, rapoartele locale, licențele aplicabile, manifestul fișierelor, cache-urile, șabloanele și eventualele date private. Nu includeți etichetele de test în intrările de predicție. Nu folosiți aceleași rezultate pentru calibrare și evaluare.
- `youtube_comments.csv` și `attention_peaks.csv`: scoase din sarcinile curente la decizia utilizatorului; șabloanele istorice rămân în raw, nu sunt livrabile. `tiktok_trends.csv`: opțional, necolectat în documentația primită, amânat.
- Asistență AI (ChatGPT) pentru cercetare, cod, verificări și centralizare. Nu s-au efectuat modificări Git sau backend în cadrul acestei centralizări.

## Inventarul documentelor individuale

Toate cele 31 documente distincte ca fișier, în afara registrului principal, sunt indexate aici. Unele versiuni repetă conținutul documentelor anterioare; aceasta nu înseamnă surse independente.

- [artists_v2/SOURCES_artists_v2.md](artists_v2/SOURCES_artists_v2.md)
- [artists_v3/SOURCES_artists_v3.md](artists_v3/SOURCES_artists_v3.md)
- [artists_v3/SOURCES_artists_v3_1_update.md](artists_v3/SOURCES_artists_v3_1_update.md)
- [behavior_v1/SOURCES_behavior.md](behavior_v1/SOURCES_behavior.md)
- [behavior_v2/SOURCES_behavior.md](behavior_v2/SOURCES_behavior.md)
- [behavior_v2/SOURCES_behavior_update.md](behavior_v2/SOURCES_behavior_update.md)
- [behavior_v3/SOURCES_behavior.md](behavior_v3/SOURCES_behavior.md)
- [behavior_v3/SOURCES_behavior_update.md](behavior_v3/SOURCES_behavior_update.md)
- [behavior_v3/SOURCES_behavior_v3.md](behavior_v3/SOURCES_behavior_v3.md)
- [charts_ro_v2/SOURCES_charts_ro.md](charts_ro_v2/SOURCES_charts_ro.md)
- [doby_music_behavior_v2/SOURCES_music_behavior.md](doby_music_behavior_v2/SOURCES_music_behavior.md)
- [doby_test_songs_v1/SOURCES_test_songs.md](doby_test_songs_v1/SOURCES_test_songs.md)
- [doby_v1/SOURCES_doby_v1.md](doby_v1/SOURCES_doby_v1.md)
- [doby_v1/SOURCES_music_listening.md](doby_v1/SOURCES_music_listening.md)
- [doby_v1/SOURCES_population_original.md](doby_v1/SOURCES_population_original.md)
- [geography_v1/SOURCES_geo.md](geography_v1/SOURCES_geo.md)
- [localities_patch_v1/SOURCES_localities_patch.md](localities_patch_v1/SOURCES_localities_patch.md)
- [localities_v1/SOURCES_localities.md](localities_v1/SOURCES_localities.md)
- [localities_v2/SOURCES_localities.md](localities_v2/SOURCES_localities.md)
- [localities_v3/SOURCES_localities_patch.md](localities_v3/SOURCES_localities_patch.md)
- [localities_v3/SOURCES_localities_v2.md](localities_v3/SOURCES_localities_v2.md)
- [market_actual/SOURCES_market_actual.md](market_actual/SOURCES_market_actual.md)
- [market_v1/SOURCES_market.md](market_v1/SOURCES_market.md)
- [music_audience_v1/SOURCES_music_audience.md](music_audience_v1/SOURCES_music_audience.md)
- [music_v1/SOURCES_music_charts.md](music_v1/SOURCES_music_charts.md)
- [network_v1/SOURCES_network_v2.md](network_v1/SOURCES_network_v2.md)
- [refresh_v1/SOURCES_refresh_2026-12-12.md](refresh_v1/SOURCES_refresh_2026-12-12.md)
- [retention_v1/SOURCES_retention.md](retention_v1/SOURCES_retention.md)
- [SOURCES_charts_ro.md](SOURCES_charts_ro.md)
- [SOURCES_platform_usage.md](SOURCES_platform_usage.md)
- [validation_v1/SOURCES_validation.md](validation_v1/SOURCES_validation.md)

---

## Documentația demografică originală (păstrată)

# HIT LAB — Population data provenance

Access / processing date: 2026-12-12. Reference date of population: 2021-12-01 (RPL 2021 definitive census). These are not 2026 population figures.

## Primary source
- INS, RPL 2021, Tabel 1.02, structure of resident population by age, sex, county and residence.
- https://www.recensamantromania.ro/rezultate-rpl-2021/rezultate-definitive-caracteristici-demografice/
- https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.02.xlsx
- Original workbook supplied by the team. Sheet `TAB. 1.2_RPL2021`, rows 9–75 (total), 83–149 (male), 156–222 (female), 229–295 (urban), 300–371 (rural); columns C–T. The workbook contains unrounded shares, not directly published headcounts in these cells.

## Reconstruction and validation
`build_population.py` uses rational reconstruction of the unrounded age shares and their common denominator, then checks that the reconstructed integer age counts sum to the denominator and reproduce the original shares within 1e-14. Each county total is independently matched against the census totals republished at https://judete.rou.ro/populatie/ (all 42 exact matches). For each county and each original age group, male + female and urban + rural both equal total. National sums: 19,053,815 residents; 9,245,540 male; 9,808,275 female; 9,939,102 urban. National 18-group counts match those republished on the same cross-check page. The source workbook labels the penultimate group `80 - 85`; the cross-check lists the matching count as 80–84 and the last group as 85+. This is the interpretation used here. Bucharest has zero rural residents (all urban; identity also verified).

Official complementary table with directly published counts: https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.03_1.3.1-si-1.03.2.xls (listed on the official census page; download could not be completed in this environment). Reconstructed cells should not be described as independently checked against that file.

## Geographic fields
Permanent Committee on Geographical Names (PCGN), Romania Toponymic Factfile, 2025, pp. 4–6: https://www.ecoi.net/en/file/local/2136760/Romania_Toponymic_Factfile.pdf . County seats and their approximate point coordinates converted from degrees/minutes/seconds to decimal degrees; not county centroids or actual household positions. Ilfov and Bucharest have the same seat coordinate in the source; simulator must handle this and should not represent these as distinct geographic centroids. County codes are consistent with API.md v1.

## Outputs
- `population_county_rpl2021_exact.csv`: 42 rows. Reconstructed counts for 18 published census age groups, total, sex, residence, urban share, and geographic metadata. No assumed age splits. `assumption=false` for the demographic counts (reconstructed from source and internally validated, not directly downloaded as counts).
- `population_age_sex_rpl2021.csv`: 1,512 rows (42 × 2 × 18). Reconstructed joint age-by-sex counts in original five-year groups, not age-specific preferences or behaviours.
- `population_county_draft.csv`: 42 rows. PROVISIONAL integration schema. `age_13_15` and `age_16_24` are assumptions (`assumption=true` for those two fields): round(2/5 × count 10–14 + 1/5 × count 15–19), and round(4/5 × count 15–19) + count 20–24, respectively. Uniform distribution inside each five-year group; not observed age-specific counts. Other age bins are exact sums of original age groups. `pop_total`, `male`, `female`, `urban_share` include all ages, not just 13+. Simulator must normalize age weights over 13+ and not claim to model the complete population by age. No extra assumption column added to avoid altering the agreed schema; this document explicitly marks the two fields. Do not replace data/fake/ or rename draft to production until Doby confirms exact headers and accepts these assumptions. If exact single-year county ages become available, replace both estimated fields.

## Limitations and disclosure
TEMPO POP105A queries failed in the user's browser; no 2026 dataset was obtained. Census shares are historical, and age estimation is not validation of music preferences or commercial prediction. Data are aggregated; no personal records are included. AI assistance (ChatGPT) was used for source discovery, code and validation. No GitHub writes performed. Review original data reuse terms and retain attribution.
