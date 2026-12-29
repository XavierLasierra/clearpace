import type { Dictionary } from "../translator";

export const caMethodNotes = {
  "method-note.fitness-score.title": "ClearPace - Ritmes segons el nivell de forma",
  "method-note.fitness-score.body": `# Ritmes segons el nivell de forma

**Què és.** El nivell de forma és un número que es calcula a partir d'una cursa recent. ClearPace el fa servir per fixar els ritmes d'entrenament i preveure temps de cursa. Surt de les equacions que Jack Daniels i Jimmy Gilbert van publicar el 1979, no de taules de llibres amb drets d'autor.

**Les fórmules.**

- Oxigen que costa córrer a una velocitat *v* (metres per minut): VO2 = −4.60 + 0.182258·v + 0.000104·v²
- Part del VO2max que s'aguanta durant *t* minuts: 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t)
- Nivell de forma = oxigen que costa el ritme de cursa ÷ aquesta part.

**Els ritmes d'entrenament** són velocitats amb un cost d'oxigen que és un percentatge del nivell de forma: suau, al voltant del 63–73 %; llindar, 88 %; intervals, 97,5 % (més o menys el ritme d'una cursa de 3K a 5K); repeticions, 107 %. El ritme de marató és el previst per a una marató. Els temps de cursa es preveuen resolent les mateixes equacions. Els percentatges són una elecció de ClearPace, propera a les taules de ritmes que fan servir molts entrenadors; no són el resultat d'un estudi.

**Què diuen els estudis, i els límits.** En les proves de ClearPace, els temps previstos i els nivells de forma coincideixen quan es converteixen en tots dos sentits amb un marge de 0,01, per a nivells de 30 a 75 i distàncies de 5K a marató, i també coincideixen amb un altre programa que resol les equacions del 1979; fora d'aquest rang no s'han comprovat. Les previsions suposen que has entrenat per a aquella distància: un 5K ràpid preveu un temps de marató que gairebé ningú aconsegueix sense les tirades llargues necessàries. La calor, les pujades i el cansament fan més lent qualsevol ritme. Actualitza la teva cursa recent quan tinguis un resultat nou.

VDOT és una marca de The Run SMART Project. ClearPace no hi té cap relació; el seu nivell de forma fa servir les equacions que Daniels i Gilbert van publicar el 1979.

**Fonts.**

- Daniels J, Gilbert J. *Oxygen Power: Performance Tables for Distance Runners.* 1979.

{disclaimer}
`,
  "method-note.polarized.title": "ClearPace - Entrenament polaritzat",
  "method-note.polarized.body": `# Entrenament polaritzat

**Què és.** Gairebé tot es corre suau, i les sessions de qualitat són clarament intenses: intervals i repeticions curtes. Es passa poc temps al punt mig, el llindar. Les descripcions d'esportistes de resistència d'elit situen al voltant del 80 % de les sessions a intensitat suau (Seiler, 2010).

**Com el fa servir ClearPace.** Les setmanes de base tenen repeticions curtes; les de progressió, intervals i repeticions; i les específiques, intervals i repeticions. En els plans de marató, les repeticions de les setmanes específiques es canvien per un rodatge a ritme de marató, perquè aquest és el ritme de la cursa mateixa; amb un sol dia intens per setmana, aquest rodatge és la sessió intensa. ClearPace tria els tipus de sessió; no mesura ni imposa un repartiment 80/20 del teu temps.

**Què diuen els estudis, i els límits.** Un assaig de 9 setmanes amb esportistes de resistència ben entrenats va veure més millores amb l'entrenament polaritzat que amb el de llindar, el d'alta intensitat o el de molt volum (Stöggl i Sperlich, 2014). Una metaanàlisi del 2024 amb 17 estudis va veure que el polaritzat millorava més el VO2peak que altres repartiments, sobretot en programes de menys de 12 setmanes i en esportistes de més nivell, sense avantatge en proves contrarellotge ni en altres mesures de rendiment (Oliveira et al., 2024). La majoria dels estudis són curts i es van fer amb esportistes entrenats, no amb corredors populars.

**Fonts.**

- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? *Int J Sports Physiol Perform.* 2010;5(3):276–91.
- Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. *Front Physiol.* 2014;5:33.
- Oliveira PS, Boppre G, Fonseca H. Comparison of polarized versus other types of endurance training intensity distribution on athletes' endurance performance: a systematic review with meta-analysis. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

{disclaimer}
`,
  "method-note.pyramidal.title": "ClearPace - Entrenament piramidal",
  "method-note.pyramidal.body": `# Entrenament piramidal

**Què és.** Gairebé tot es corre suau, una part més petita a ritme llindar (exigent però controlat) i la més petita a ritme d'intervals o més ràpid. El temps baixa a mesura que puja la intensitat, com en una piràmide. Una revisió sobre corredors de fons molt entrenats i d'elit va veure que la majoria entrena així, i que el polaritzat és més comú entre corredors de 1500 m i en el període de competició (Casado et al., 2022).

**Com el fa servir ClearPace.** Les setmanes de base tenen un fartlek per sensacions. Les de progressió, un rodatge a ritme llindar i intervals. Les específiques, la sessió més semblant a la cursa (intervals per a 5K i 10K, llindar per a la mitja marató, un rodatge a ritme de marató per a la marató) i, a més, llindar o intervals.

**Què diuen els estudis, i els límits.** La metaanàlisi del 2024 citada a la nota del polaritzat va veure que aquell mètode millorava més el VO2peak, sobretot en programes de menys de 12 setmanes, sense avantatge en altres mesures de rendiment. Tria el que més t'agradi i puguis repetir.

**Fonts.**

- Casado A, González-Mohíno F, González-Ravé JM, Foster C. Training periodization, methods, intensity distribution, and volume in highly trained and elite distance runners: a systematic review. *Int J Sports Physiol Perform.* 2022;17(6):820–33.
- Oliveira PS, Boppre G, Fonseca H. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

{disclaimer}
`,
  "method-note.block.title": "ClearPace - Entrenament per fases",
  "method-note.block.body": `# Entrenament per fases

**Què és.** El pla avança per fases, cadascuna amb la seva funció: base (sumar quilòmetres suaus), progressió (més quilòmetres i sessions de qualitat més llargues), específica (sessions properes al ritme i a l'esforç de la cursa) i posada a punt (menys quilòmetres per arribar amb les cames descansades).

**Les regles que segueix ClearPace.**

- De les setmanes anteriors a la posada a punt, al voltant del 40 % són de base, el 30 % de progressió i la resta específiques.
- El pla comença amb els quilòmetres que corres ara i puja un 9 % per setmana sobre la setmana més llarga fins aleshores.
- Més o menys una de cada quatre setmanes, comptant enrere des de la més llarga, és un 15 % més lleugera; mai en les dues primeres. La pujada continua la setmana després, amb un salt d'al voltant del 28 %.
- El màxim de quilòmetres depèn de la distància de la cursa i dels dies que corres, i mai és menor que el que corres ara.
- La tirada llarga dura com a màxim 150 minuts (180 per a la marató) i les altres sessions 90, perquè qui corre més a poc a poc no passi hores de més corrent. Aquests límits són una elecció de ClearPace.
- La posada a punt dura 2 setmanes (70 % i després 40 % de la setmana més llarga, una baixada mitjana del 45 %) de 5K a mitja marató, i 3 setmanes (75 %, 55 %, 35 %) per a la marató, amb una sessió de qualitat per setmana.

**Què diuen els estudis, i els límits.** Una metaanàlisi de diversos esports de resistència va veure les millores més grans amb una posada a punt d'unes 2 setmanes que abaixa el volum un 41–60 % i manté la intensitat (Bosquet et al., 2007). Una altra metaanàlisi del 2023 amb 14 estudis hi va coincidir: fins a 3 setmanes, amb el volum reduït un 41–60 % i la mateixa intensitat i freqüència (Wang et al., 2023). Fer una setmana més lleugera cada poques setmanes és un costum dels entrenadors, no el resultat d'un estudi. No està demostrat que cap ritme de pujada concret eviti lesions.

**Fonts.**

- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. *PLoS One.* 2023;18(5):e0282838.

{disclaimer}
`,
  "method-note.strength.title": "ClearPace - Entrenament de força",
  "method-note.strength.body": `# Entrenament de força

**Què és.** Exercicis amb molt de pes (esquats, pes mort, pujades al calaix, elevacions de bessons) i salts (a peu coix, gambades amb salt, salts al calaix), a més de córrer. Tria fins a 2 **dies de força** en crear un pla, i ClearPace afegeix una sessió a cadascun.

**Quan fer-ho.** Tu tries els dies; només queda descartat el de la tirada llarga. Si aquell dia també corres, ClearPace posa la força a la tarda.

- El millor: la tarda d'un dia intens. Corre primer i fes la força almenys 3 hores després (millor 6), perquè els dies intensos siguin intensos i els suaus, suaus.
- Si no, un dia de descans i, com a última opció, la tarda d'un dia suau. Evita el dia abans de la tirada llarga o d'una sessió intensa.
- En les fases de base i progressió: 40 minuts cadascuna. En les setmanes específiques: una de 40 minuts i, si en fas dues per setmana, una altra de lleugera de 25. En la posada a punt: una sessió lleugera de 20 minuts, a principis de setmana. La setmana de la cursa: cap.

**Què diuen els estudis.** En assajos controlats, 2–3 sessions de força per setmana durant 8–12 setmanes van fer més eficients corredors entrenats: gastaven menys energia al mateix ritme (Balsalobre-Fernández et al., 2016). Una revisió més àmplia va veure els millors resultats en combinar molt de pes i salts (Llanos-Lagos et al., 2024). Córrer just després de fer força, o al revés, redueix l'efecte de totes dues coses: deixar 6 hores o més va funcionar millor que no deixar descans (Robineau et al., 2016). La millora dura setmanes, així que reduir la força abans d'una cursa costa poc.

**Què fa ClearPace amb la força.** Les sessions i els entrenaments de força es mesuren en temps. No compten mai per a la distància setmanal, les alertes ni les regles de seguretat de córrer. Un entrenament de força del teu rellotge («Strength training» a Garmin) s'aparella amb la sessió de força d'aquell dia.

**Fonts.**

- Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. Effects of strength training on running economy in highly trained runners: a systematic review with meta-analysis of controlled trials. *J Strength Cond Res.* 2016;30(8):2361–8.
- Llanos-Lagos C, Ramirez-Campillo R, Moran J, Sáez de Villarreal E. Effect of strength training programs in middle- and long-distance runners' economy at different running speeds: a systematic review with meta-analysis. *Sports Med.* 2024. https://doi.org/10.1007/s40279-023-01978-y
- Robineau J, Babault N, Piscione J, Lacome M, Bigard AX. Specific training effects of concurrent aerobic and strength exercises depend on recovery duration. *J Strength Cond Res.* 2016;30(3):672–83.

{disclaimer}
`,
  "method-note.safety.title": "ClearPace - Regles de seguretat",
  "method-note.safety.body": `# Regles de seguretat

ClearPace crea tots els plans dins d'aquestes regles. Cada regla té dos nivells: un avís et demana que ho revisis, i un incompliment vol dir que el pla se la salta.

- **Quilòmetres per setmana.** Avís quan una setmana supera en més d'un 10 % i més de 5 km la més llarga fins aleshores; incompliment per sobre del 30 % i 10 km. Les proves són febles: no s'ha demostrat que la «regla del 10 %» eviti lesions (Buist et al., 2008), i en principiants només alguns tipus de lesió van ser més comuns després de pujar més d'un 30 % en dues setmanes (Nielsen et al., 2014).
- **Setmanes més lleugeres.** En plans de 12 setmanes o més, com a màxim 5 setmanes seguides sense una que estigui almenys un 8 % per sota de la més llarga fins aleshores.
- **Pes de la tirada llarga.** Avís quan la tirada llarga és més del 35 % de la setmana (45 % en setmanes de quatre dies de córrer o menys), incompliment per sobre del 55 %. Les guies per a qui corre molts quilòmetres solen aconsellar un 25–30 %; els plans per a principiants amb pocs quilòmetres solen passar d'aquí.
- **Sessions intenses.** Avís amb més de 2 per setmana, incompliment amb més de 3, i avís si n'hi ha dues en dies seguits. El límit de 2 és un criteri propi de ClearPace, no el resultat d'un estudi. Els fartleks, els tests i les curses compten com a intensos.
- **Posada a punt.** D'1–2 setmanes de 5K a mitja marató i de 2–3 per a la marató, amb una baixada mitjana del 41–60 % respecte de la setmana més llarga (Bosquet et al., 2007).

**Les alertes** comparen el que has corregut amb el teu pla. Un exemple: córrer més d'un 10 % per sobre de la teva distància més llarga dels 30 dies anteriors. En un estudi amb 5205 corredors, les lesions van ser més comunes després d'aquests salts (Frandsen et al., 2025); és una relació, no una prova de la causa. Altres alertes avisen d'una setmana molt per sobre del pla, de rodatges suaus fets amb massa intensitat i de sessions perdudes o de més. Cada alerta explica el motiu. Pots mantenir el pla; res no canvia si tu no ho decideixes.

**El que ClearPace no promet.** La relació entre càrrega aguda i crònica es mostra només com a informació: els estudis indiquen que no prediu les lesions de manera fiable (Impellizzeri et al., 2020, 2021). Cap regla pot prometre que no et lesionaràs.

**Fonts.**

- Buist I, Bredeweg SW, van Mechelen W, et al. No effect of a graded training program on the number of running-related injuries in novice runners. *Am J Sports Med.* 2008;36(1):33–9.
- Nielsen RØ, Parner ET, Nohr EA, et al. Excessive progression in weekly running distance and risk of running-related injuries. *J Orthop Sports Phys Ther.* 2014;44(10):739–47.
- Frandsen JSB, Hulme A, Parner ET, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. *Br J Sports Med.* 2025;59(17):1203–10. https://doi.org/10.1136/bjsports-2024-109380
- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Impellizzeri FM, Tenan MS, Kempton T, et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. *Int J Sports Physiol Perform.* 2020;15(6):907–13.
- Impellizzeri FM, Woodcock S, Coutts AJ, et al. What role do chronic workloads play in the acute to chronic workload ratio? *Sports Med.* 2021;51(3):581–92.

{disclaimer}
`,
  "method-note.disclaimer.title": "ClearPace - No és consell mèdic",
  "method-note.disclaimer.body": `# No és consell mèdic

ClearPace és una eina educativa, i la fas servir sota la teva responsabilitat. Els seus plans, ritmes i alertes surten de mètodes d'entrenament publicats i de les regles de seguretat que expliquen aquestes notes. No són consell mèdic ni substitueixen un entrenador, un metge o un fisioterapeuta. ClearPace no està pensat per a menors de 18 anys.

- Consulta un metge abans de començar a entrenar, o d'entrenar molt més, si tens un problema de cor, pressió alta, diabetis, asma o una altra malaltia de llarga durada, si prens medicació de manera habitual, si estàs embarassada, si és la teva primera vegada fent exercici o hi tornes després d'una aturada llarga, o si t'estàs recuperant d'una malaltia o lesió.
- Truca a emergències si tens dolor al pit, un desmai o molta dificultat per respirar. Deixa de córrer i demana consell mèdic si tens mareigs, palpitacions o un dolor que empitjora.
- Un dolor que canvia la teva manera de córrer és motiu per descansar, no per seguir el pla.
- La calor, la humitat i l'altitud fan més dur qualsevol ritme. Abaixa el ritme, beu i salta't les sessions intenses en condicions extremes.

Tu decideixes el que corres. ClearPace no canvia mai el teu pla si tu no ho decideixes.
`,
} as const satisfies Dictionary;
