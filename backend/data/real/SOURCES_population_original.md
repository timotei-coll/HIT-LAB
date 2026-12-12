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
