# HIT LAB — General music audience scenario

## Source
INCFC, Barometrul de Consum Cultural 2025: Rutine, ritualuri și comunități sociale, published November 2026. DOI: https://doi.org/10.61789/bcc.25 . PDF mirror: https://cdn.edupedu.ro/wp-content/uploads/2026/11/Cultura-Barometru.pdf . Accessed 2026-12-12.

Page 59, section 5.1, graph 1: 96% reported listening to music in the previous 12 months. Page 13–14, methodology: nationally representative sample of 1,060 Romanian residents aged 18+, telephone interviews (CATI), reported maximum sampling error ±3.1 percentage points at 95% confidence. Public launch: https://agerpres.ro/2026/11/19/directorul-general-al-institutului-national-pentru-cercetare-si-formare-culturala-consumul-cultural---1615003 .

## Implementation and assumptions
- The source is not an online-only, daily or 30-day listening indicator, nor a measure of exposure to any specific new track.
- The 96% quota is applied to the simulated audience as a scenario assumption. The survey covers adults only; representativeness for other age groups is not established. The module does not set or assume any age threshold for agents.
- At 10,000 agents the fixed quota is exactly 9,600. Preserve the existing online flags; select additional general-music listeners uniformly without replacement from agents not flagged online. This selection is a modelling assumption; seed 42 provides reproducibility.
- Do not overwrite music_listening_by_age.csv or reinterpret its online rates. Keep population and platform data unchanged. The new general listener flag denotes potential audience, not guaranteed plays. Discovery via offline channels requires a separate exposure mechanism; do not generate online streams solely because general_music_listener is true.
- If online listeners exceed the requested general quota, report an error rather than suppress them.
- The survey statistic is public; no source microdata or reproduced report passages are bundled. Confirm reuse conditions if distributing derived project assets.

## Integration
Keep the configuration separate from existing CSVs. Doby can place the Python module in backend/sim/ and the JSON in backend/data/real/ if that matches his actual layout. Call general_music_flags with the existing boolean online-listener flags in agent order, using the rate and seed from the JSON, then assign each returned flag as a separate general_music_listener attribute. Adapt field names to actual implementation. Do not change the existing online flag.

Run `python music_audience.py` for standalone tests. The 4,678 online listeners in the test are the team-reported simulator count, not independently measured or hardcoded in the function. Backend integration has not been tested.
