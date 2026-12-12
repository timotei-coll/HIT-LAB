# HIT LAB — handoff behavior v3 (12 December 2026)

## Decision and scope
The two input CSVs are byte-identical to behavior_v2. No new statistical value was added or replaced. Source years, original links, transformations and known limitations: SOURCES_behavior.md and SOURCES_behavior_update.md. Each nonempty input cell is an assumption/proxy, as recorded in behavior_assumptions.csv. Both sources' permission for integration/redistribution in the AI product remains unconfirmed. Treat this package as a candidate for review; obtain clearance before deployment or public redistribution. If clearance is not obtained, retain Doby's explicitly synthetic development setup instead of presenting the survey proxies as authorized real data. No claim of empirical predictive validity.

## Contract confirmed by Doby
- Destination: backend/data/real/ relative to repository root. Preserve the two CSV schemas and all seven age groups (28 and 49 rows).
- population.py currently samples only ages 16–64 (five strata, 420 demographic cells). The CSV entries for 13–15 and 65+ are not used; no fallback is assigned to these inactive ages.
- Active platform rates: 15 survey-informed account-ownership proxies and 5 missing Spotify rates. Active genre rates: 35 survey-informed proxies, no missing cells. Categories are nonexclusive; no sum-to-one normalization.
- The 2023 survey data are adult responses; applying them to ages 16–17 is extrapolation. Hip-hop is a broad proxy for trap, classical is an incomplete proxy for other, and pop/dance split is heuristic. Platform rates represent account membership proxies, not daily use or streaming.

## Separate fallback configuration
behavior_fallbacks.json contains exactly five explicit Spotify probabilities of 0.5 (one per active age group), inherited from the current Doby development code. This is a purely synthetic baseline with no statistical source and no age-specific evidence. Expected Spotify membership is 5,000/10,000, not a guarantee or a real Romanian market share. Do not equate this with online music consumption or condition it on online listening without a separately documented model decision. No genre fallback is needed. A valid observed CSV value, including zero, takes precedence over a configured fallback. Missing active rates without an explicit fallback fail rather than silently using 0.5. Inactive groups remain unchanged. A missing CSV or configuration file fails for the new real-data loader. The current fake-data route can retain its original behavior.

## Integration (Doby only; no automatic code modification)
After clearance, copy platform_usage.csv, genre_by_age.csv, behavior_fallbacks.json into backend/data/real/. Copy behavior_rates.py into backend/sim/. In population.py, keep the existing load_rates definition for fake/legacy development and add the following at its start (before rates = {}):

```python
    if Path(folder).name == "real":
        from sim.behavior_rates import load_rates as load_documented_rates
        return load_documented_rates(folder, filename, category, rate, codes)
```

This explicit opt-in replaces the hard-coded real-mode fallback with the JSON policy. It keeps the call signature and the (rates, uses_assumptions) return type. Both platform_mock and genre_mock are True because all active rates are proxies or synthetic. Keep the existing overall mock=True: individual behavior, affinities and propagation are still synthetic. Restart the backend or call generate_population.cache_clear() after changing input files (the generator is cached). Do not change engine.py, network_params.json, the 9600 audience module, or demographics. The engine does not currently load artists.csv directly in the supplied version. Platform/genre masks influence target filters; genre affinity has a fixed 0.40 weight; no change is proposed here.

## Audit
Run `python audit_behavior.py --data . --population path/to/population_county.csv` from the package or specify a different data folder. The audit uses only standard-library Python, checks exact combinations, uniqueness, finite rates, explicit fallback coverage, and reports expected counts weighted across the five active groups only. These are expectations of a model, not actual simulated counts or confidence intervals. The earlier v2 audit included all seven groups, so its counts are not directly comparable.

The generator integration test used the uploaded population.py, the existing 2021 demographic CSVs available in this environment, Eurostat listening data and the supplied audience module, with a temporary copy of the proposed loader change. It compares old/new masks at the same seed. It does not test the current 2025 population file, network module or the full engine; Doby must rerun those tests in his repository.
