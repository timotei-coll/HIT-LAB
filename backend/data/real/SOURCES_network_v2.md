# HIT LAB — Rețeaua socială: proveniență și compatibilitate

Verificat la 12 decembrie 2026. Destinația confirmată de Doby: `backend/data/real/network_params.json`. Acest document nu schimbă schema JSON sau codul simulatorului.

## Configurația curentă raportată de Doby

| Parametru | Valoare | Proveniență și interpretare |
|---|---:|---|
| min_friends | 5 | Ipoteză tehnică a echipei; nu minim observat în populație. |
| max_friends | 50 | Limită tehnică a echipei; nu maxim observat. |
| avg_friends | 25 | Ipoteză a echipei privind gradul mediu vizat; Pew (S1) oferă numai un reper extern pentru ordinul de mărime. |
| same_county_weight | 0.60 | Pondere de selecție propusă de echipă; S2 motivează proximitatea, nu valoarea numerică. |
| similar_age_weight | 0.20 | Pondere de selecție propusă de echipă; S2 și S3 motivează similaritatea de vârstă, nu valoarea numerică. |
| similar_genre_weight | 0.15 | Pondere de selecție propusă de echipă; S4 motivează similaritatea muzicală, nu valoarea numerică. |
| random_connection_weight | 0.05 | Ipoteză tehnică pentru conexiuni nespecifice; fără calibrare empirică. |

Ponderile însumează 1. Interpretarea exactă depinde de `backend/sim/network.py`, care nu a fost inspectat. Ponderile nu sunt procente observate ale muchiilor. Un prieten poate îndeplini simultan mai multe criterii. Cele două ținte de 50% din documentația v1 erau ipoteze despre fracțiile rezultate, nu ponderi și nici observații statistice. Nu se transferă automat în schema curentă.

## Propagare (propunere, nu schimbare de schemă)

`share_probability_if_liked = 0.05` și `post_probability_if_loved = 0.02` sunt ipoteze necalibrate. În v1 unitatea era reacția eligibilă. Propunerea lui Doby de a utiliza agent eligibil / zi poate fi adoptată explicit ca ipoteză nouă, fără a susține că este echivalentă cu parametrizarea v1 sau că este măsurată. Definiți eligibilitatea, reexpunerea, deduplicarea și posibilitatea de repetare. Nu adăugați chei în JSON fără acordul echipei și verificarea motorului. Pentru sensibilitate, încercați separat 0.025/0.05/0.10 și 0.01/0.02/0.04, în aceeași unitate temporală; nu sunt intervale statistice.

## Surse verificate

S1. Pew Research Center, Social Media Update 2014, publicat 9 ianuarie 2015, secțiunea Facebook. Sondaj SUA: mediană 155 contacte Facebook și mediană 50 contacte considerate prieteni propriu-ziși. Nu este o medie, nu este România și nu justifică exact gradul 25 sau 50. https://www.pewresearch.org/internet/2015/01/09/demographics-of-key-social-networking-platforms-2/

S2. Bailey et al., The Determinants of Social Connectedness in Europe (2020), abstract și introducere. Date Facebook agregate între regiuni NUTS2; conectivitatea scade cu distanța și este asociată cu similaritatea demografică. Nu estimează fracția legăturilor în același județ sau ponderea de 0.60. CC BY 4.0. https://pmc.ncbi.nlm.nih.gov/articles/PMC7541167/

S3. Beate Völker, Birds of a feather — forever? (2022), abstract; panel olandez de 19 ani privind omogenitatea prieteniilor la adulți. Nu furnizează ponderea 0.20 pentru România. https://pubmed.ncbi.nlm.nih.gov/36652215/

S4. Selfhout et al., The role of music preferences in early adolescents' friendship formation and stability (2009), abstract; anchetă longitudinală în Țările de Jos privind similaritatea preferințelor muzicale și formarea prieteniilor. Nu justifică numeric ponderea 0.15 și nu reprezintă întreaga populație. https://pubmed.ncbi.nlm.nih.gov/18164756/

## Verificări solicitate lui Doby

Pentru N=10000 și 250696 conexiuni raportate: dacă sunt muchii unice nedirecționate, gradul mediu este 50.1392 și depășește limita 50; dacă sunt intrări de adiacență numărate de două ori, sunt 125348 muchii și gradul mediu 25.0696. Pentru graf direcționat, media gradului de ieșire este 25.0696. Confirmați unitatea, min/max/medie realizate, simetria (dacă se intenționează graf nedirecționat), lipsa buclelor și duplicatelor, fracțiile observate pe județ/vârstă/gen. Recomandarea este păstrarea configurației testate, fără creșterea gradului la 50 în lipsa calibrării. Rulați analize de sensibilitate cu aceleași seed-uri și fără utilizarea etichetelor de test la calibrare. Testele funcționale nu validează realismul empiric.
