# HIT LAB — Doby CSV schema v1

Processing date: 2026-12-12. This is a schema adaptation of existing research; see `data/raw/SOURCES.md`, `SOURCES_platform_usage.md` and `SOURCES_music_listening.md` for detailed provenance. No GitHub writes.

## population_county.csv (588 data rows)
Source: INS RPL 2021, reference date 2021-12-01, table 1.02, https://www.recensamantromania.ro/rezultate-rpl-2021/rezultate-definitive-caracteristici-demografice/ and https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.02.xlsx . The original workbook provides unrounded age shares; integer counts were reconstructed and checked in build_population.py. Input: `population_age_sex_rpl2021.csv` (1512 rows). County totals independently cross-checked against https://judete.rou.ro/populatie/ .

42 counties including Bucharest × 7 age bands × 2 sexes. The `county` field is the API code, `sex` is F or M. Counts are integers, not percentages. The model covers residents aged 13+, not the entire population. Estimated 13+ total = 16,417,374; estimated excluded under-13 total = 2,636,441; all ages = 19,053,815. These are historical census-based figures, not 2026 figures.

**assumption=true for every population cell in age groups 13-15 and 16-24**. Source gives five-year age bands. For each county-sex separately, allocate round(2/5 × N10-14) to 13–14 and round(1/5 × N15-19) to age 15; use the remaining N15-19 plus N20-24 for 16–24. Uniform within-band assumption, integer rounding, conserves counts across the split. Results can differ slightly from the earlier county-only draft because rounding is now at county-sex level. All other age bins are direct sums of reconstructed source counts (assumption=false). No assumption column is added because Doby specified exact headers. This metadata must accompany the CSV. Simulator should normalize over 13+ counts and use joint county-age-sex frequencies.

## counties.csv (42 data rows)
Source: PCGN Romania Toponymic Factfile, 2025, pp. 4–6, https://www.ecoi.net/en/file/local/2136760/Romania_Toponymic_Factfile.pdf . Coordinates of county seats from previously reconstructed metadata, approximate point locations, not county centroids or real agent positions. Ilfov and Bucharest share a seat coordinate in the source; do not treat these as separate centroids. UTF-8 county names; API codes as keys.

## music_listening_by_age.csv (7 data rows, supplemental; not listed in Doby schema)
Source Eurostat ISOC_CI_AC_I, I_IUMUSS1, PC_IND, RO, 2024, https://doi.org/10.2908/ISOC_CI_AC_I . API: https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_ci_ac_i?lang=EN&geo=RO&indic_is=I_IUMUSS1&unit=PC_IND . Five direct survey estimates; 13–15 and 65+ empty, not zero. 65–74 = 10.58% only, not a 65+ measurement. Rates are fractions of individuals in the respective age group for music online (including streaming, online radio and downloads). Not a per-platform adoption rate. Keep as supplemental until Doby agrees to use it. Empty fields replace literal null in previous CSV per Doby's contract.

## platform_usage_template.csv (28 data rows; NOT a real calibration table)
All rates deliberately empty: available DSA account/recipient totals and Instagram age composition cannot directly identify P(platform use | age group). The required metric needs compatible denominators and age-specific user counts or documented modeling assumptions. Template is not named platform_usage.csv to avoid accidental integration. See `SOURCES_platform_usage.md` for previous research.

## Reproduction
With original CSVs in data/raw/, also place the original `music_listening_by_age_draft.csv` there (generated from `eurostat_music_ro.json` with `build_music_listening.py`). Run `python data/raw/doby_v1/adapt_doby.py data/raw data/raw/doby_verified` from the repository root. Script uses Python standard library only. It checks all codes, uniqueness, complete joint groups, integer nonnegative counts, accounting identities, population totals, coordinate bounds and music rate bounds. AI assistance (ChatGPT) used for transformation and checks. No simulator integration test yet.
