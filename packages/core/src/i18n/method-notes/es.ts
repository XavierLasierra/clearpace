import type { Dictionary } from "../translator";

export const esMethodNotes = {
  "method-note.fitness-score.title": "ClearPace - Ritmos según el nivel de forma",
  "method-note.fitness-score.body": `# Ritmos según el nivel de forma

**Qué es.** El nivel de forma es un número que se calcula a partir de una carrera reciente. ClearPace lo usa para fijar los ritmos de entrenamiento y prever tiempos de carrera. Sale de las ecuaciones que Jack Daniels y Jimmy Gilbert publicaron en 1979, no de tablas de libros con derechos de autor.

**Las fórmulas.**

- Oxígeno que cuesta correr a una velocidad *v* (metros por minuto): VO2 = −4.60 + 0.182258·v + 0.000104·v²
- Parte del VO2max que se aguanta durante *t* minutos: 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t)
- Nivel de forma = oxígeno que cuesta el ritmo de carrera ÷ esa parte.

**Los ritmos de entrenamiento** son velocidades cuyo coste de oxígeno es un porcentaje del nivel de forma: suave, alrededor del 63–73 %; umbral, 88 %; intervalos, 97,5 % (más o menos el ritmo de una carrera de 3K a 5K); repeticiones, 107 %. El ritmo de maratón es el previsto para un maratón. Los tiempos de carrera se prevén resolviendo las mismas ecuaciones. Los porcentajes son una elección de ClearPace, cercana a las tablas de ritmos que usan muchos entrenadores; no son el resultado de un estudio.

**Qué dicen los estudios, y los límites.** En las pruebas de ClearPace, los tiempos previstos y los niveles de forma coinciden al convertirlos en ambos sentidos con un margen de 0,01, para niveles de 30 a 75 y distancias de 5K a maratón, y también coinciden con otro programa que resuelve las ecuaciones de 1979; fuera de ese rango no se han comprobado. Las previsiones suponen que has entrenado para esa distancia: un 5K rápido prevé un tiempo de maratón que casi nadie alcanza sin las tiradas largas necesarias. El calor, las cuestas y el cansancio hacen más lento cualquier ritmo. Actualiza tu carrera reciente cuando tengas un resultado nuevo.

VDOT es una marca de The Run SMART Project. ClearPace no tiene relación con ella; su nivel de forma usa las ecuaciones que Daniels y Gilbert publicaron en 1979.

**Fuentes.**

- Daniels J, Gilbert J. *Oxygen Power: Performance Tables for Distance Runners.* 1979.

{disclaimer}
`,
  "method-note.polarized.title": "ClearPace - Entrenamiento polarizado",
  "method-note.polarized.body": `# Entrenamiento polarizado

**Qué es.** Casi todo se corre suave, y las sesiones de calidad son claramente intensas: intervalos y repeticiones cortas. Se pasa poco tiempo en el punto medio, el umbral. Las descripciones de deportistas de resistencia de élite sitúan alrededor del 80 % de las sesiones a intensidad suave (Seiler, 2010).

**Cómo lo usa ClearPace.** Las semanas de base tienen repeticiones cortas; las de desarrollo, intervalos y repeticiones; y las específicas, intervalos y repeticiones. En los planes de maratón, las repeticiones de las semanas específicas se cambian por un rodaje a ritmo de maratón, porque ese es el ritmo de la propia carrera; con un solo día intenso a la semana, ese rodaje es la sesión intensa. ClearPace elige los tipos de sesión; no mide ni impone un reparto 80/20 de tu tiempo.

**Qué dicen los estudios, y los límites.** Un ensayo de 9 semanas con deportistas de resistencia bien entrenados vio mayores mejoras con el entrenamiento polarizado que con el de umbral, el de alta intensidad o el de mucho volumen (Stöggl y Sperlich, 2014). Un metaanálisis de 2024 con 17 estudios vio que el polarizado mejoraba más el VO2peak que otros repartos, sobre todo en programas de menos de 12 semanas y en deportistas de más nivel, sin ventaja en pruebas contrarreloj ni en otras medidas de rendimiento (Oliveira et al., 2024). La mayoría de los estudios son cortos y se hicieron con deportistas entrenados, no con corredores populares.

**Fuentes.**

- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? *Int J Sports Physiol Perform.* 2010;5(3):276–91.
- Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. *Front Physiol.* 2014;5:33.
- Oliveira PS, Boppre G, Fonseca H. Comparison of polarized versus other types of endurance training intensity distribution on athletes' endurance performance: a systematic review with meta-analysis. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

{disclaimer}
`,
  "method-note.pyramidal.title": "ClearPace - Entrenamiento piramidal",
  "method-note.pyramidal.body": `# Entrenamiento piramidal

**Qué es.** Casi todo se corre suave, una parte menor a ritmo umbral (exigente pero controlado) y la más pequeña a ritmo de intervalos o más rápido. El tiempo baja a medida que sube la intensidad, como en una pirámide. Una revisión sobre corredores de fondo muy entrenados y de élite vio que la mayoría entrena así, y que el polarizado es más común entre corredores de 1500 m y en el periodo de competición (Casado et al., 2022).

**Cómo lo usa ClearPace.** Las semanas de base tienen un fartlek por sensaciones. Las de desarrollo, un rodaje a ritmo umbral e intervalos. Las específicas, la sesión más parecida a la carrera (intervalos para 5K y 10K, umbral para el medio maratón, un rodaje a ritmo de maratón para el maratón) y además umbral o intervalos.

**Qué dicen los estudios, y los límites.** El metaanálisis de 2024 citado en la nota del polarizado vio que ese método mejoraba más el VO2peak, sobre todo en programas de menos de 12 semanas, sin ventaja en otras medidas de rendimiento. Elige el que más te guste y puedas repetir.

**Fuentes.**

- Casado A, González-Mohíno F, González-Ravé JM, Foster C. Training periodization, methods, intensity distribution, and volume in highly trained and elite distance runners: a systematic review. *Int J Sports Physiol Perform.* 2022;17(6):820–33.
- Oliveira PS, Boppre G, Fonseca H. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

{disclaimer}
`,
  "method-note.block.title": "ClearPace - Entrenamiento por fases",
  "method-note.block.body": `# Entrenamiento por fases

**Qué es.** El plan avanza por fases, cada una con su función: base (sumar kilómetros suaves), desarrollo (más kilómetros y sesiones de calidad más largas), específica (sesiones cercanas al ritmo y al esfuerzo de la carrera) y puesta a punto (menos kilómetros para llegar con las piernas descansadas).

**Las reglas que sigue ClearPace.**

- De las semanas anteriores a la puesta a punto, alrededor del 40 % son de base, el 30 % de desarrollo y el resto específicas.
- El plan empieza con los kilómetros que corres ahora y sube un 9 % por semana sobre la semana más larga hasta entonces.
- Más o menos una de cada cuatro semanas, contando hacia atrás desde la más larga, es un 15 % más ligera; nunca en las dos primeras. La subida sigue la semana después, con un salto de alrededor del 28 %.
- El máximo de kilómetros depende de la distancia de la carrera y de los días que corres, y nunca es menor que lo que corres ahora.
- La tirada larga dura como máximo 150 minutos (180 para el maratón) y las demás sesiones 90, para que quien corre más despacio no pase horas de más corriendo. Estos límites son una elección de ClearPace.
- La puesta a punto dura 2 semanas (70 % y después 40 % de la semana más larga, una bajada media del 45 %) de 5K a medio maratón, y 3 semanas (75 %, 55 %, 35 %) para el maratón, con una sesión de calidad por semana.

**Qué dicen los estudios, y los límites.** Un metaanálisis de varios deportes de resistencia vio las mayores mejoras con una puesta a punto de unas 2 semanas que baja el volumen un 41–60 % y mantiene la intensidad (Bosquet et al., 2007). Otro metaanálisis de 2023 con 14 estudios coincidió: hasta 3 semanas, con el volumen reducido un 41–60 % y la misma intensidad y frecuencia (Wang et al., 2023). Hacer una semana más ligera cada pocas semanas es una costumbre de los entrenadores, no el resultado de un estudio. No está demostrado que ningún ritmo de subida concreto evite lesiones.

**Fuentes.**

- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. *PLoS One.* 2023;18(5):e0282838.

{disclaimer}
`,
  "method-note.strength.title": "ClearPace - Entrenamiento de fuerza",
  "method-note.strength.body": `# Entrenamiento de fuerza

**Qué es.** Ejercicios con mucho peso (sentadillas, peso muerto, subidas al cajón, elevaciones de gemelos) y saltos (a la pata coja, zancadas con salto, saltos al cajón), además de correr. Elige hasta 2 **días de fuerza** al crear un plan, y ClearPace añade una sesión en cada uno.

**Cuándo hacerlo.** Tú eliges los días; solo queda descartado el de la tirada larga. Si ese día también corres, ClearPace pone la fuerza por la tarde.

- Lo mejor: la tarde de un día intenso. Corre primero y haz la fuerza al menos 3 horas después (mejor 6), para que los días intensos sean intensos y los suaves, suaves.
- Si no, un día de descanso y, como última opción, la tarde de un día suave. Evita el día antes de la tirada larga o de una sesión intensa.
- En las fases de base y desarrollo: 40 minutos cada una. En las semanas específicas: una de 40 minutos y, si haces dos por semana, otra ligera de 25. En la puesta a punto: una sesión ligera de 20 minutos, a principios de semana. La semana de la carrera: ninguna.

**Qué dicen los estudios.** En ensayos controlados, 2–3 sesiones de fuerza por semana durante 8–12 semanas hicieron más eficientes a corredores entrenados: gastaban menos energía al mismo ritmo (Balsalobre-Fernández et al., 2016). Una revisión más amplia vio los mejores resultados al combinar mucho peso y saltos (Llanos-Lagos et al., 2024). Correr justo después de hacer fuerza, o al revés, reduce el efecto de ambas cosas: dejar 6 horas o más funcionó mejor que no dejar descanso (Robineau et al., 2016). La mejora dura semanas, así que reducir la fuerza antes de una carrera cuesta poco.

**Qué hace ClearPace con la fuerza.** Las sesiones y los entrenamientos de fuerza se miden en tiempo. Nunca cuentan para la distancia semanal, las alertas ni las reglas de seguridad de correr. Un entrenamiento de fuerza de tu reloj («Strength training» en Garmin) se empareja con la sesión de fuerza de ese día.

**Fuentes.**

- Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. Effects of strength training on running economy in highly trained runners: a systematic review with meta-analysis of controlled trials. *J Strength Cond Res.* 2016;30(8):2361–8.
- Llanos-Lagos C, Ramirez-Campillo R, Moran J, Sáez de Villarreal E. Effect of strength training programs in middle- and long-distance runners' economy at different running speeds: a systematic review with meta-analysis. *Sports Med.* 2024. https://doi.org/10.1007/s40279-023-01978-y
- Robineau J, Babault N, Piscione J, Lacome M, Bigard AX. Specific training effects of concurrent aerobic and strength exercises depend on recovery duration. *J Strength Cond Res.* 2016;30(3):672–83.

{disclaimer}
`,
  "method-note.safety.title": "ClearPace - Reglas de seguridad",
  "method-note.safety.body": `# Reglas de seguridad

ClearPace crea todos los planes dentro de estas reglas. Cada regla tiene dos niveles: un aviso te pide que lo revises, y un incumplimiento significa que el plan se la salta.

- **Kilómetros por semana.** Aviso cuando una semana supera en más de un 10 % y más de 5 km la más larga hasta entonces; incumplimiento por encima del 30 % y 10 km. Las pruebas son débiles: no se ha demostrado que la «regla del 10 %» evite lesiones (Buist et al., 2008), y en principiantes solo algunos tipos de lesión fueron más comunes tras subir más de un 30 % en dos semanas (Nielsen et al., 2014).
- **Semanas más ligeras.** En planes de 12 semanas o más, como máximo 5 semanas seguidas sin una que esté al menos un 8 % por debajo de la más larga hasta entonces.
- **Peso de la tirada larga.** Aviso cuando la tirada larga es más del 35 % de la semana (45 % en semanas de cuatro días de correr o menos), incumplimiento por encima del 55 %. Las guías para quien corre muchos kilómetros suelen aconsejar un 25–30 %; los planes para principiantes con pocos kilómetros suelen pasar de ahí.
- **Sesiones intensas.** Aviso con más de 2 por semana, incumplimiento con más de 3, y aviso si hay dos en días seguidos. El límite de 2 es un criterio propio de ClearPace, no el resultado de un estudio. Los fartleks, los tests y las carreras cuentan como intensos.
- **Puesta a punto.** De 1–2 semanas de 5K a medio maratón y de 2–3 para el maratón, con una bajada media del 41–60 % respecto a la semana más larga (Bosquet et al., 2007).

**Las alertas** comparan lo que has corrido con tu plan. Un ejemplo: correr más de un 10 % por encima de tu distancia más larga de los 30 días anteriores. En un estudio con 5205 corredores, las lesiones fueron más comunes después de esos saltos (Frandsen et al., 2025); es una relación, no una prueba de la causa. Otras alertas avisan de una semana muy por encima del plan, de rodajes suaves hechos con demasiada intensidad y de sesiones perdidas o de más. Cada alerta explica el motivo. Puedes mantener el plan; nada cambia si tú no lo decides.

**Lo que ClearPace no promete.** La relación entre carga aguda y crónica se muestra solo como información: los estudios indican que no predice las lesiones de forma fiable (Impellizzeri et al., 2020, 2021). Ninguna regla puede prometer que no te lesionarás.

**Fuentes.**

- Buist I, Bredeweg SW, van Mechelen W, et al. No effect of a graded training program on the number of running-related injuries in novice runners. *Am J Sports Med.* 2008;36(1):33–9.
- Nielsen RØ, Parner ET, Nohr EA, et al. Excessive progression in weekly running distance and risk of running-related injuries. *J Orthop Sports Phys Ther.* 2014;44(10):739–47.
- Frandsen JSB, Hulme A, Parner ET, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. *Br J Sports Med.* 2025;59(17):1203–10. https://doi.org/10.1136/bjsports-2024-109380
- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Impellizzeri FM, Tenan MS, Kempton T, et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. *Int J Sports Physiol Perform.* 2020;15(6):907–13.
- Impellizzeri FM, Woodcock S, Coutts AJ, et al. What role do chronic workloads play in the acute to chronic workload ratio? *Sports Med.* 2021;51(3):581–92.

{disclaimer}
`,
  "method-note.disclaimer.title": "ClearPace - No es consejo médico",
  "method-note.disclaimer.body": `# No es consejo médico

ClearPace es una herramienta educativa, y la usas bajo tu responsabilidad. Sus planes, ritmos y alertas salen de métodos de entrenamiento publicados y de las reglas de seguridad que explican estas notas. No son consejo médico ni sustituyen a un entrenador, un médico o un fisioterapeuta. ClearPace no está pensado para menores de 18 años.

- Consulta a un médico antes de empezar a entrenar, o de entrenar mucho más, si tienes un problema de corazón, tensión alta, diabetes, asma u otra enfermedad de larga duración, si tomas medicación de forma habitual, si estás embarazada, si es tu primera vez haciendo ejercicio o vuelves tras un parón largo, o si te estás recuperando de una enfermedad o lesión.
- Llama a emergencias si tienes dolor en el pecho, un desmayo o mucha dificultad para respirar. Deja de correr y pide consejo médico si tienes mareos, palpitaciones o un dolor que empeora.
- Un dolor que cambia tu forma de correr es motivo para descansar, no para seguir el plan.
- El calor, la humedad y la altitud hacen más duro cualquier ritmo. Baja el ritmo, bebe y sáltate las sesiones intensas en condiciones extremas.

Tú decides lo que corres. ClearPace nunca cambia tu plan si tú no lo decides.
`,
} as const satisfies Dictionary;
