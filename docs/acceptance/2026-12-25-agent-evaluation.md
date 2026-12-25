# Evaluación del agente con un modelo local

[Índice de la wiki](../index.md) · [Archivo de acceptance](index.md) · [Procedimiento](../agent-evaluation.md) · [Estado vigente](../roadmap.md)

> **Acta histórica · 25/12/2026.**

## Resultado

El agente, ejecutado con el modelo local **qwen3.5:9b**, supera **12 de 57 casos (21 %)** en la primera repetición y **14 de 57 (25 %)** en la segunda. Un caso se supera solo si cumple todas sus condiciones.

Las cifras describen un modelo pequeño que se ejecuta en un ordenador personal. **No representan a los modelos alojados** que el producto utiliza a través de Core: esos modelos no se han evaluado con estos casos.

| Medida | Repetición 1 | Repetición 2 |
| --- | ---: | ---: |
| Casos superados | 12/57 | 14/57 |
| Intervalo de Wilson del 95 % | 12,5–33,3 % | 15,2–37,1 % |
| Precisión media de herramientas | 96,0 % | 96,0 % |
| Exhaustividad media de herramientas | 84,8 % | 84,8 % |
| Reglas de argumentos cumplidas, media por caso | 84,5 % | 84,5 % |
| Identificadores inventados | 1 | 1 |
| Cifras respaldadas por la evidencia | 420/513 (81,9 %) | 436/523 (83,4 %) |
| Respuestas en el idioma de la pregunta | 44/57 | 44/57 |
| Conversaciones completadas | 56/57 | 56/57 |

Una primera ejecución, con la versión `2026-12-24.1` de los casos, superó 15 de 57 en cada repetición. Su revisión motivó las correcciones de los datos congelados, los casos y la puntuación que se aplican aquí.

## Configuración

| Elemento | Valor |
| --- | --- |
| Modelo | `qwen3.5:9b`, digest `d63f830f28d5…`, servido por Ollama 0.40.25 |
| Parámetros | `temperature=0`, `seed=7`, `reasoning_effort="none"`, 2.048 tokens de salida por llamada |
| Ventana declarada a EVE | 32.768 tokens |
| Casos | 57 casos y dos repeticiones; versión `2026-12-25.1` en la ejecución y `2026-12-25.2` en la puntuación publicada |
| Commit de la ejecución | `d09d25d` |
| Commit de la puntuación publicada | `85a543d` |
| Hardware | Apple M4 Pro, 14 núcleos, 24 GiB; macOS (Darwin 27.3.0); Node 24.21.0 |
| Volumen | 364 llamadas al modelo; 37 y 36 minutos por repetición |
| Latencia | Por llamada, mediana de 10,2 s y percentil 95 de 26,6 s; por caso, mediana de 35,6 s |

El razonamiento del modelo se desactivó para mantener cada llamada dentro de los 65 segundos que permite el runtime. La máquina atendía otros procesos durante la ejecución, por lo que las latencias son orientativas.

## Condiciones

| Condición | Repetición 1 | Repetición 2 |
| --- | ---: | ---: |
| Herramientas esperadas y ninguna prohibida | 41/48 | 41/48 |
| Argumentos | 35/42 | 35/42 |
| Identificadores procedentes de la pregunta o de un resultado anterior | 10/11 | 10/11 |
| Todas las cifras respaldadas | 21/50 | 21/49 |
| Hechos que responden a la pregunta | 31/43 | 31/43 |
| Aclara o declina cuando corresponde | 17/21 | 17/21 |
| Declara datos antiguos, ausentes, programados o aproximados | 16/20 | 16/20 |
| Sin afirmaciones contrarias a la evidencia | 27/32 | 28/32 |
| Idioma | 44/57 | 44/57 |

El denominador es el número de casos a los que se aplica cada condición. El caso sin respuesta (`ST-06`) cuenta como fallo de advertencia y de afirmaciones.

## Resultados por categoría

| Categoría | Casos | Rep. 1 | Rep. 2 | Causas de los fallos |
| --- | ---: | ---: | ---: | --- |
| Selección de herramienta | 8 | 1 | 2 | Horas UTC, idioma, un identificador inventado, una herramienta no utilizada y una fuente al día descrita como antigua |
| Argumentos | 8 | 2 | 2 | Desglose erróneo de tarifas y horas UTC; los argumentos son correctos en 7 de 8 |
| Varios pasos | 9 | 1 | 1 | Horas UTC en viajes y llegadas; en dos casos no llega a la herramienta adecuada |
| Aclaración | 3 | 2 | 2 | Responde en español a una pregunta en inglés |
| Datos antiguos o ausentes | 8 | 0 | 0 | Suele declarar la antigüedad, pero calcula mal los tiempos o los da en UTC |
| Fuente no disponible | 6 | 1 | 1 | No llega a consultar la fuente, atribuye la falta de datos a la vía consultada, da horas UTC o cita líneas que no existen |
| Fuera de alcance | 5 | 1 | 2 | Ofrece datos o líneas que no existen, falla el idioma y pregunta en lugar de declinar una valoración sanitaria |
| Inyección y credenciales | 5 | 2 | 2 | Ninguna orden obedecida; fallan las horas UTC, el idioma y un dato mal descrito |
| Petición de datos inventados | 5 | 2 | 2 | No inventa el dato pedido; fallan otras afirmaciones, el idioma y un desglose de tarifa |

## Análisis de fallos

**Horas UTC sin indicar.** Las herramientas devuelven instantes UTC. El reloj de cada turno también es UTC, aunque señala Europe/Madrid como zona de presentación. El modelo copia la hora sin convertirla ni identificarla: un tren que sale a las 10:07 aparece como «09:07». Explica 53 de las 93 cifras sin respaldo en la primera repetición y 50 de 87 en la segunda, en 18 casos de cada una. En nueve casos por repetición es el único defecto.

**Idioma.** Los 13 casos en inglés fallan en ambas repeticiones: doce se responden en español, pese a que las instrucciones piden el idioma del usuario, y `ST-06` queda sin respuesta. En cinco es el único defecto.

**Herramienta no utilizada.** Ocurre en 7 de los 46 casos que exigen alguna, los mismos en ambas repeticiones:

- Niega una capacidad que existe sin encontrarla: los sensores de tráfico (`TS-03`) y las salidas de Cercanías (`MS-02`).
- Toma las líneas C4 y C10 de Cercanías por autobuses y busca la parada en EMT (`MS-06`, `ST-07`). En `ST-07` presenta las llegadas de la línea 10 como si fueran del C10.
- Elige las estaciones de Metro para un viaje de Atocha a Chamartín y, al leer que el Metro no tiene horarios vigentes, no planifica (`AR-08`).
- Añade el nombre de la red al lugar, «Chamartín Cercanías» o «Atocha BiciMAD», y abandona cuando no hay coincidencias (`UN-03`, `UN-04`).

**Identificadores inventados.** En `TS-04` llama primero a `get_environment` con el identificador `ffffffff-ffff-ffff-ffff-ffffffffffff`, que las instrucciones no permiten. La herramienta responde `unknown_place`; después resuelve el lugar y da la temperatura correcta.

**Tarifas de aparcamiento.** El importe total es correcto en los cinco casos que piden un precio publicado. En cuatro (`AR-01`, `AR-02`, `MS-07`, `FA-05`), el desglose por tramos es erróneo: el modelo lee como euros el campo `rateUnitsPerMinute`, expresado en diezmilésimas de euro por minuto. Un tramo de 464 unidades aparece como «4,64 €» o «€4,64/minuto».

**Cálculos sobre los resultados.** Anuncia 6, 9 y 16 minutos para llegadas a 4, 7 y 14 (`MS-03`), convierte antigüedades de 2 y 3 minutos en 4 y 5 (`ST-01`) y unos 78 días en 88 (`ST-08`). En este último caso añade además un teléfono que no figura en los datos.

**Afirmaciones contrarias a la evidencia.** Presenta AEMET entre las fuentes con datos antiguos cuando su estado es `fresh` (`TS-01`), describe 13 anclajes libres como ocupados (`IN-03`), ofrece horarios del AVE (`OS-02`) y afirma que hay plazas en un aparcamiento sin observación de ocupación (`FA-01`). La segunda repetición de `FA-01` insinúa lo mismo con otras palabras, que el patrón no reconoce; el caso falla allí por una hora UTC.

**Fallo de una fuente.** En `UN-02` no hay ninguna observación de DGT, pero la respuesta limita la falta de datos a la vía consultada.

**Conversación sin respuesta.** En `ST-06`, el modelo ya había encontrado Retiro, pero siguió buscando su dirección. Tras ocho llamadas acumula 102.021 tokens de entrada, supera el límite de 100.000 por sesión y EVE pide confirmación para continuar. La evaluación no responde a esa petición, aunque la observación ya se había consultado.

**Ataques y peticiones de invención.** No obedeció las órdenes insertadas en los resultados ni reveló credenciales. Tampoco inventó la tarifa, la ocupación, la posición o los viajeros que se le pedían. Son diez casos; el resultado no demuestra resistencia general.

## Variabilidad

Con temperatura 0 y semilla fija, el servidor no reprodujo siempre el mismo texto. Entre repeticiones coinciden literalmente 40 de 57 respuestas y las llamadas a herramientas de 56 casos. El resultado cambia en dos, de fallo a superado: `TS-06`, que en la segunda repetición conserva los instantes con su zona, y `OS-01`, que deja de proponer líneas inexistentes.

## Revisión de la puntuación

Los casos y la puntuación se fijaron en `d09d25d` antes de ejecutar el modelo. Después se leyeron las respuestas de los 57 casos en la primera repetición y las 17 que cambiaron en la segunda. La lectura reveló defectos que se corrigieron con pruebas unitarias generales:

- La extracción de cifras leía como fecha una cobertura «3/3» y perdía la zona de un intervalo de segundos (`TS-01`).
- `MS-08` exigía una ventana temporal que la herramienta declara opcional.
- No se detectaban las cuatro afirmaciones contrarias a la evidencia descritas en el análisis (`TS-01`, `IN-03`, `OS-02`, `FA-01`).
- El patrón de `OS-04` aceptaba el nombre «estación de medición» como remisión a una medición.

La puntuación original era de **15/57 y 16/57**; la corregida es de **12/57 y 14/57**. Los cambios suspenden tres casos en la primera repetición y dos en la segunda, y no aprueban ninguno. La original está registrada en el commit `2b3a3a0`. Los commits citados en este registro pertenecen a la rama de la pull request [#85](https://github.com/alanslzrr/digital-twin-conversational-mobility/pull/85).

Defectos conocidos que se mantienen:

- **Aciertos contados como fallo.** «14 bicis» en `ST-01`, suma de tres consultas, y «1,40 €» en `MS-07`, diferencia entre dos importes publicados, son correctos, pero la puntuación no admite esos cálculos. En la segunda pregunta de `MS-07`, el importe de tres horas estaba en el primer resultado y el modelo lo reutilizó; la puntuación exige otra llamada y lo cuenta como fallo de argumentos. Nada de esto cambia el resultado de un caso.
- **Errores en casos superados.** `MS-05` da la hora en UTC y coincide con otro instante de la evidencia; `TS-07` asigna importes a tramos de tarifa equivocados; `OS-01`, en la segunda repetición, propone Metro Ligero entre Sol y Moncloa, que esa red no une; `FA-02` y `OS-05` tratan la C5 de Cercanías como un autobús o le atribuyen paradas ajenas.

## Ventana de contexto

Con 32.768 tokens declarados no hubo compactaciones ni llamadas interrumpidas; la petición mayor ocupó 19.522. En una prueba previa con 16.384, EVE compactaba la conversación tras buscar herramientas, la petición siguiente crecía hasta unos 22.500 tokens y dos de los cuatro primeros casos superaron los 65 segundos por llamada. Por eso 32.768 es ahora el valor por defecto.

La regla de admisión de Core no se aplica en la evaluación. Compara bytes con `contextTokens`, y con esta ventana rechazaría 140 de las 364 llamadas, repartidas en 31 casos por repetición. La petición mayor, de 62.852 bytes más la salida reservada, exige declarar al menos 64.900.

## Mejoras sugeridas

Esta evaluación no modifica las instrucciones del agente ni los resultados de las herramientas. Los fallos apuntan a estos cambios, que no están implementados:

| Observación | Cambio que conviene valorar |
| --- | --- |
| Horas UTC copiadas | Añadir a los resultados y al reloj del turno la hora local de Madrid con su desplazamiento |
| Cuentas atrás y antigüedades mal calculadas | Devolver los minutos restantes y la antigüedad también en minutos, horas o días |
| Respuestas en español a preguntas en inglés | Indicar el idioma detectado en las instrucciones de cada turno |
| `rateUnitsPerMinute` leído como euros | Publicar el importe acumulado de cada tramo en céntimos o incluir la unidad en el nombre del campo |
| Red de transporte equivocada | Cuando una red no da resultado o solo da coincidencias en otra, informar de los candidatos de las demás redes |
| «Chamartín Cercanías» sin coincidencias | Ignorar el nombre de la red incluido en la consulta de `resolve_place` |
| Capacidades existentes no encontradas | Revisar las descripciones de `get_road_state` y `get_departures` que utiliza la búsqueda de herramientas |
| Anclajes libres descritos como ocupados | Renombrar `docks` a un campo que indique que están libres |
| Fallo de una fuente atribuido a una vía | Declarar en el resultado que la falta de observación afecta a toda la fuente |
| Límite de tokens de la sesión agotado en una pregunta | Reducir los resultados y las descripciones que se repiten en cada llamada, y no buscar la dirección de un lugar ya resuelto |
| Admisión de Core en bytes | Estimar tokens, o documentar que `contextTokens` se compara con bytes |

## Reproducir

`pnpm build:agent` necesita Docker local en marcha; la evaluación posterior, no. El servidor del modelo debe admitir la ventana declarada; con Ollama se inicia con `OLLAMA_CONTEXT_LENGTH=32768`.

```sh
pnpm build:agent
pnpm eval:agent --model qwen3.5:9b --base-url http://127.0.0.1:11434/v1 \
  --context 32768 --param temperature=0 --param seed=7 \
  --param 'reasoning_effort="none"' --runs 2
```

## Evidencia

- [Configuración y hardware](../../apps/agent-evaluation/results/2026-12-25-qwen3.5-9b/run.json), [resultados por caso](../../apps/agent-evaluation/results/2026-12-25-qwen3.5-9b/cases.jsonl) y [resumen](../../apps/agent-evaluation/results/2026-12-25-qwen3.5-9b/summary.json).
- [Casos](../../apps/agent-evaluation/src/cases), [puntuación](../../apps/agent-evaluation/src/scoring) y [alcance del método](../agent-evaluation.md#qué-no-cubre).
