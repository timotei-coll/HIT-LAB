# Localități România — candidat preliminar

Sursa populației: INS, RPL 2021, rezultate definitive, tabelul 1.22, populația rezidentă la 1 decembrie 2021. https://www.recensamantromania.ro/

Prelucrarea inițială: Dorin Spoaller (2026), Recensămintele României 2011 și 2021, localitate cu localitate. https://github.com/dorinspoaller/recensamant-ro-2011-2021 — fișierele date/sate.csv și date/uat.csv, primite de la utilizator. Licența declarată pentru curățarea și legarea datelor: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); atribuiți INS pentru date. Coordonatele provin, conform README al autorului, din baza-de-date-localitati-romania, declarată în domeniul public. Nu am verificat independent licența sursei geografice inițiale sau identitatea fișierelor cu o versiune upstream; SHA-256 ale intrărilor sunt în report.json.

Transformări HIT-LAB: selecție câmpuri, coduri auto județe, păstrare cod SIRUTA, filtrare conservatoare a coordonatelor, asterisc confidențial transformat în celulă goală, sortare după SIRUTA. Coordonatele sunt latitudine/longitudine zecimale aproximative; datum-ul original nu a fost verificat independent. București apare prin cele șase sectoare, nu printr-un rând suplimentar pentru municipiu. Nu se combină cu populația UAT (dublă numărare). Totalurile de populație sunt 2021, nu 2025.

`localities_candidate.csv` păstrează toate cele 13.596 de rânduri, cu valori lipsă explicite. `localities_complete_candidate.csv` păstrează 13.179 rânduri fără lipsuri și fără coordonate comune sau în afara unui dreptunghi larg (43.5–48.3 N, 20–30 E). Acest subset nu reprezintă întreaga populație: lipsesc inclusiv sectoarele Bucureștiului. Nu normaliza populația pe acest subset pentru a simula întreaga țară. `localities_audit.csv` conține motivele și coordonatele originale ale celor 417 rânduri semnalate. Coordonatele comune nu sunt neapărat eronate, dar nu pot fi diferențiate fără sursă independentă. Nu s-au imputat populații confidențiale, nici coordonate. Diferența agregată între totalurile UAT și suma populațiilor publicate este 96, fără alocare individuală. Nu a fost verificată apartenența punctelor la poligoanele județelor, deoarece GeoJSON-ul nu a fost furnizat. Nu este încă un fișier final pentru data/real.

Reproducere: python build_localities.py sate.csv uat.csv --out .

## Actualizare v2: verificare spatiala

Contururi: fisierul romania_counties.geojson generat anterior din geoBoundaries gbOpen ROU ADM1, cu codurile HIT-LAB. Consultati SOURCES_geo.md si county_boundary_provenance.json din geography_v1 pentru atribuirea si licenta exacte ale contururilor. SHA-256 al fisierului utilizat in report.json.

Metoda: test punct in poligon (inclusiv multipoligoane, goluri si margini), in WGS84 presupus pentru puncte, fata de geometria simplificata. Se accepta doar punctele incluse intr-un singur judet, cel declarat. Nu s-au reparat sau mutat coordonate. Testul nu demonstreaza pozitia exacta a localitatii si nu valideaza topologia contururilor. Textul v1 de mai sus descrie etapa preliminara; rezultatul v2 este in report.json.

localities.csv: numai randuri cu toate campurile disponibile si apartenenta spatiala verificata. localities_all.csv: inventarul complet cu coordonate suspecte eliminate, fara imputare. localities_spatial_audit.csv: motivele excluderii din subsetul pentru harta. coverage_by_county.csv: acoperire; nu folositi subsetul pentru estimarea intregii populatii, in special Bucuresti. Populatia este cea din 2021.
