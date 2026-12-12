# music_listening_by_age_draft.csv — HIT LAB

- Original producer: Eurostat (ESTAT).
- Dataset: ISOC_CI_AC_I, Individuals - internet activities.
- Indicator: I_IUMUSS1 (online music listening, including web radio, music streaming, or downloading music).
- Geography: RO; frequency: annual; unit: PC_IND (percentage of individuals).
- Reference year: 2024 (latest common year with observations for the five exact API age groups in the supplied export).
- Data update timestamp in the export: 2026-04-17T11:00:00+0200.
- Access date: 2026-12-12.
- DOI: https://doi.org/10.2908/ISOC_CI_AC_I
- Raw API query: https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_ci_ac_i?lang=EN&geo=RO&indic_is=I_IUMUSS1&unit=PC_IND
- Survey metadata: https://ec.europa.eu/eurostat/cache/metadata/en/isoc_i_esms.htm
- Raw file: eurostat_music_ro.json
- Reproduction: python build_music_listening.py eurostat_music_ro.json music_listening_by_age_draft.csv

## Transformation and validation

The script reads the dimension indices in JSON-stat, resolves each observation, and divides the reported percentage by 100. It checks the source dimensions, most recent common year, observation flags and the valid percentage interval. No extrapolation or imputation is applied.

Seven rows: five source observations and two missing values. The observed rows (16-24, 25-34, 35-44, 45-54, 55-64) have no observation flag in the source. `assumption=false` means no estimate was made, including for unavailable values. The literal CSV `null` must be parsed as a missing value, not zero.

13-15: no corresponding observation; Y0_15 also has no observations. 65+: no complete observation; the source reports 10.58% for 65-74 in 2024, but no value for 75+. The 65-74 rate is a reference only and must not be presented as a measured rate for 65+.

The overall source observation (IND_TOTAL) is 42.20% for 2024, for the surveyed population, not necessarily every resident. Values are survey-based estimates, not individual records. This indicator includes more than streaming alone and does not specify platform preferences, daily use, song completion, or sharing rates. Age-specific rates have different denominators, and are not intended to sum to 1.

## Integration

Draft pending confirmation of the simulator's CSV reader and missing-value handling. Do not silently substitute zero or a fabricated probability. If a proxy or imputation is needed, agree with the simulation owner, label it assumption=true and record the methodology. No changes were made to GitHub.
