# HIT LAB — charts_ro, versiunea 2
Data prelucrării: 12 decembrie 2026.

## Sursa
Güncel Gürsel Artıktay (2026), *National music charts on YouTube and Spotify, 43 countries, May 2018 to October 2026: weekly chart positions, home country assignments, validation sample and code*, versiunea 1.0.1, Zenodo, 25 octombrie 2026. https://doi.org/10.5281/zenodo.23645386 . Date originale: YouTube Charts, conform documentației autorului. Metodologie YouTube: https://support.google.com/youtube/answer/9014376 .

Intrări: `youtube_top100_positions_2025.csv.gz` și `youtube_top100_positions_2026.csv.gz`, încărcate de Matei. MD5-urile coincid cu cele publicate în Zenodo (vezi report.json). Lucrarea asociată este în evaluare, conform descrierii arhivei; verificarea checksum-ului confirmă identitatea fișierelor, nu acuratețea fiecărei poziții față de YouTube.

## Transformări
- Selectare cc=ro, date săptămânale week_end, ranguri 1–50. 94 săptămâni consecutive între 2025-01-02 și 2026-10-15; 9.400 de rânduri Top 100 în sursă, dintre care 4.700 Top 50.
- 2 rânduri cu același identificator al piesei și aceeași săptămână au fost excluse, păstrând rangul numeric mai bun. Un rând aflat la egalitate de rang 49, cu aceleași vizualizări, a fost exclus pentru compatibilitate cu cheia unică (date,platform,rank). Pentru egalitate se păstrează prima poziție din ordinea originală; nu se atribuie arbitrar rangul 50. Toate excluderile apar în charts_ro_exclusions.csv. În sursa Top 100 se păstrează toate rândurile inclusiv anomaliile.
- Rezultat: 4.697 rânduri, 599 identificatori de piese distincți, 91 ediții complete și 3 cu 49 de poziții. 2025: 2.600 rânduri; 2026: 2.097 rânduri. Nu s-au interpolat săptămâni și nu s-au modificat cifrele.
- Schema API v1: date,platform,rank,song_title,artist_name,genre,streams,views. Date = sfârșitul săptămânii din sursă. Views = vizualizările săptămânale ale piesei raportate în clasament, nu persoane unice, nici vizualizările unui singur clip neapărat. Streams și genre sunt goale (necunoscute/neaplicabile), nu zero. Nu se atribuie genul artistului tuturor pieselor sale. Creditele artiștilor sunt păstrate ca în sursă.
- charts_ro_provenance.csv păstrează cheia sursă, data lansării dacă este disponibilă, poziția precedentă și durata în clasament; nu reprezintă un manifest verificat de videoclipuri oficiale. charts_ro_source_top100.csv păstrează toate pozițiile românești originale. Nu se amestecă aceste tabele cu charts_ro.csv.
- Nu am concatenat pachetul market_actual, pentru a păstra seria YouTube omogenă și continuă. Datele mai recente din noiembrie/decembrie din pachetul anterior rămân referințe separate.

## Utilizare în simulare
Se pot compara traiectoriile săptămânale, durata prezenței în top și rangurile, fără a interpreta absența din top drept zero vizualizări. Pentru calibrare și validare se folosesc perioade/piese distincte și se evită informațiile de după momentul predicției. Datele nu furnizează retenție pe secundă, skip, like, share ori comentarii. Ele nu dovedesc singure puterea predictivă a simulatorului. Nici attention_peaks.csv, nici youtube_comments.csv nu sunt generate din aceste date.

## Licență și statut
Zenodo declară CC BY 4.0 pentru date/documentație, MIT pentru codul autorului și precizează că termenii platformelor subiacente se aplică redistribuirii clasamentelor. Atribuire: Artıktay (2026), DOI de mai sus, filtrare și transformare HIT LAB. Nu s-a confirmat autorizarea specifică pentru integrare AI sau redistribuire. Pachet candidat pentru audit intern, nu se publică și nu se integrează în produs înaintea clarificării permisiunilor. Auditul structural a trecut și nu certifică drepturile de utilizare.
