# HIT LAB — Referință empirică de retenție Deezer

## Sursa
Bruno Sguerra, Viet-Anh Tran, Romain Hennequin (Deezer Research), *Ex2Vec: Characterizing Users and Items from the Mere Exposure Effect*, Proceedings of the 17th ACM Conference on Recommender Systems (RecSys 2023).
- Dataset publicat la 16 septembrie 2023: https://doi.org/10.5281/zenodo.8316236
- Licență declarată pe Zenodo: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
- Verificat la 12 decembrie 2026.
- Fișier original: `new_release_stream.csv`, MD5 publicat și verificat: `5e9b3929b3451cbc9b947bcefb8c9020`.
- Transformări HIT LAB: agregare per item anonim, calcularea ratelor; identificatorii au prefix local `deezer_ex2vec_`. Nu se exportă identificatori de utilizatori sau evenimente individuale.

## Metodologie
O observație este un eveniment de ascultare, nu o persoană distinctă. `y=1` indică ascultarea a peste 80% din durata piesei, `y=0` indică ascultarea a cel mult 80%. `timestamp` este timpul în secunde raportat la prima observație a setului, nu poziția în piesă.

`retention_by_song.csv`:
- `song_id`: identificator local derivat din itemId anonim; nu se asociază cu ID-urile pieselor Timotei.
- `listening_events`: număr total de evenimente pentru piesă.
- `over_80_count`: număr de evenimente cu y=1.
- `at_most_80_count`: număr de evenimente cu y=0.
- `over_80_rate`: over_80_count / listening_events, în intervalul 0–1.

Se păstrează toate evenimentele furnizate, inclusiv ascultările repetate. Nu se deduplică după userId/itemId. Scriptul verifică checksum-ul, schema, validitatea itemId, timestamp și y și reconcilierea totalurilor.

## Rezultate și utilizare
1.583.815 evenimente, 879 itemi, 846.718 evenimente peste 80%, 737.097 cel mult 80%. Rata ponderată după numărul de evenimente: 53,460663%. Media neponderată a ratelor pieselor: 48,256196%. Mediana: 52,575107%. Numărul minim de evenimente per piesă: 196.

Se poate utiliza ca reper extern pentru probabilitatea de ascultare a peste 80% din durată. În simulator, această metrică trebuie calculată separat, pe baza duratei ascultate efectiv; `listened + loved` din motorul existent nu este demonstrat echivalent cu acest prag. Nici y=0 nu demonstrează că utilizatorul a apăsat skip. Nu seta direct probabilitatea de skip la 46,54%.

## Limitări
Datele nu sunt reprezentative pentru România în 2026. Nu există durată de ascultare în secunde, durată totală a piesei, nume, genuri, țară sau legături cu piesele de test. Nu se poate construi o curbă de retenție ori un `attention_peaks.csv` autentic din acest set. Nu se folosesc rezultatele drept validare a capacității predictive pe piesele lui Timotei. Nu se schimbă schema API, engine.py sau alte fișiere ale echipei.

Pentru vârfuri reale: este necesară o curbă autorizată pe secunde sau pe fracții din durată, asociată cu song_id și durata piesei. Retenția și reluările sunt indicatori diferiți. Pentru reproducere, rulați `python build_retention.py path/to/new_release_stream.csv --out verified`.
