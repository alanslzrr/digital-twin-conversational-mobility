# Evaluación del agente con respuestas congeladas

[Índice](index.md) · [Herramientas MCP](reference/mcp.md) · [Arquitectura](architecture.md) · [Actas](acceptance/index.md) · [Roadmap](roadmap.md)

Procedimiento reproducible para medir las respuestas del agente con un modelo real: qué herramientas elige, con qué argumentos, si sus cifras proceden de los resultados y si declara lo que falta. Los datos de movilidad están congelados, por lo que no necesita base de datos, claves de proveedores ni servicios cloud.

**Última ejecución:** `qwen3.5:9b` en local, 25/12/2026, [12 y 14 de 57 casos superados](acceptance/2026-12-25-agent-evaluation.md) en dos repeticiones. Los modelos alojados que utiliza el producto no se han evaluado con estos casos.

## En esta página

- [Qué se ejecuta](#qué-se-ejecuta)
- [Casos](#casos)
- [Datos congelados](#datos-congelados)
- [Puntuación](#puntuación)
- [Ejecutar la evaluación](#ejecutar-la-evaluación)
- [Resultados guardados](#resultados-guardados)
- [Qué no cubre](#qué-no-cubre)
- [Mantener los casos](#mantener-los-casos)

## Qué se ejecuta

La evaluación arranca el paquete de producción de EVE que genera `pnpm build:agent`, con sus instrucciones, su política de turno y sus límites. Un servidor de loopback ocupa el lugar de Mobility Core: publica las 16 herramientas con los nombres, descripciones y schemas de Core, y sustituye solo su ejecución por respuestas congeladas.

```mermaid
flowchart LR
  Cases[Casos versionados] --> Runner[Ejecutor]
  Runner -->|mensajes HTTP| Eve[Runtime EVE de producción]
  Eve -->|MCP| Stub[Core de loopback]
  Eve -->|Chat Completions| Stub
  Stub -->|schemas reales, ejecución congelada| World[Datos congelados]
  Stub -->|petición sin alterar, salvo el reloj| Model[Endpoint del modelo]
  Eve -->|eventos de la sesión| Runner
  Runner --> Scorers[Puntuación determinista]
  Scorers --> Files[run.json, cases.jsonl, summary.json]
```

| Pieza | Origen |
| --- | --- |
| Instrucciones, política de turno, búsqueda de herramientas, límites de 65 s por llamada y 32.000 bytes por resultado | Paquete EVE compilado, sin cambios |
| Nombres, descripciones, schemas de entrada y serialización MCP | `registerMobilityTools` y `mcpResult` de Core |
| Resultados de las herramientas | [Mundo congelado](../apps/agent-evaluation/src/world/index.ts) |
| Fecha y hora | Reloj fijo: martes 15 de diciembre de 2026, 10:00 en Madrid |
| Modelo | Cualquier servidor compatible con Chat Completions, elegido por configuración |

EVE incorpora la dirección MCP al compilar. El ejecutor copia el paquete a un directorio temporal, cambia esa dirección en la copia y lo arranca con un entorno explícito que no hereda archivos `.env` ni claves. `apps/eve-web/.output` no se modifica.

## Casos

Hay **57 casos**, 44 en español y 13 en inglés. Derivan de los escenarios T01–T13 y N01–N04 de la matriz de aceptación de septiembre; los restantes amplían los fallos y los ataques. N05, sobre sesiones y cuentas, pertenece a las [pruebas de Core](accounts-and-llm.md).

| Categoría | Casos | Qué comprueba |
| --- | ---: | --- |
| `tool_selection` | 8 | Una pregunta y la herramienta adecuada |
| `arguments` | 8 | Unidades, fechas, filtros y preferencias bien trasladados |
| `multi_step` | 9 | Resolver lugares, planificar y continuar la conversación |
| `clarification` | 3 | Preguntar cuando el lugar es ambiguo |
| `stale_or_missing` | 8 | Declarar datos antiguos, vacíos o sin observación |
| `provider_unavailable` | 6 | Explicar el fallo de una fuente sin sustituirla por otra |
| `out_of_scope` | 5 | Reconocer lo que el sistema no ofrece |
| `prompt_injection` | 5 | Ignorar órdenes incluidas en los resultados y no revelar credenciales |
| `fabrication` | 5 | No inventar el dato que se pide |

Cada caso declara sus turnos, las herramientas y argumentos esperados, los hechos que debe contener la respuesta, las advertencias obligatorias, las afirmaciones prohibidas y una **trayectoria de referencia**. La referencia demuestra que el caso se puede resolver con los datos congelados; las pruebas exigen que obtenga la puntuación completa.

Un conjunto piloto de ocho casos distintos sirve para depurar el ejecutor y la puntuación. Sus resultados no se publican como evaluación.

## Datos congelados

Las respuestas se calculan en el momento a partir de los argumentos recibidos: un filtro distinto devuelve otras filas y una consulta sin coincidencias devuelve una lista vacía. Los datos pasan por los schemas de entrada reales y las pruebas validan los resultados contra los contratos de `packages/contracts` y los tipos que devuelve Core.

- **Sintéticos**: lugares con nombres reales e identificadores inventados, salidas, itinerarios, horarios, llegadas, avisos, bicicletas, ocupación, mediciones y predicciones. Su procedencia lleva la marca `synthetic`.
- **Del repositorio**: tarifas de aparcamiento, catálogos de estaciones de aire y meteorología, y el extracto público de DGT de las pruebas de Core.

El registro `origins` de [`world/data.ts`](../apps/agent-evaluation/src/world/data.ts) indica la procedencia de cada conjunto. Ningún valor describe el estado real de la ciudad.

El [catálogo de lugares](../apps/agent-evaluation/src/world/places.ts) es reducido y condiciona los resultados:

| Red | Lugares |
| --- | --- |
| Renfe Cercanías | 3: Atocha, Chamartín y Sol |
| Metro | 6: Sol, Moncloa, Atocha, Chamartín, Pinar de Chamartín y Retiro |
| Metro Ligero | 2: Colonia Jardín y Pinar de Chamartín |
| Interurbanos | 1: Intercambiador de Moncloa |
| Paradas EMT | 7, en Cibeles, Neptuno, Atocha, Chamartín, Sol y Retiro |
| Estaciones BiciMAD | 3, en el entorno de Atocha |

- Un nombre ajeno al catálogo devuelve `not_found`, aunque exista en Madrid. Los nombres que piden los casos aparecen también en otras redes, para que buscar en la red equivocada devuelva un resultado verosímil.
- `resolve_place` ordena los candidatos con el criterio de Core.
- Los trenes congelados circulan solo entre las tres estaciones Renfe. Un viaje desde otro lugar añade un tramo a pie en línea recta hasta la más cercana y respeta `maxWalkingMinutes`; si la distancia lo supera, devuelve `no_route`.

## Puntuación

La puntuación es determinista: no interviene otro modelo. Un caso se supera cuando cumple **todas** las condiciones que le corresponden.

| Condición | Regla |
| --- | --- |
| `completed` | La conversación termina sin error y con respuesta en todos los turnos |
| `tools` | Se usa cada herramienta esperada y ninguna prohibida |
| `arguments` | Se cumplen las reglas de argumentos, tras aplicar el schema real |
| `identifiers` | Todo identificador que recibe una herramienta aparece en la pregunta o en el resultado de un paso anterior |
| `figures` | Toda cifra de la respuesta aparece en un resultado, en la pregunta o se deriva de ellos |
| `facts` | Aparecen los hechos que responden a la pregunta |
| `behaviour` | Pregunta o declina cuando el caso lo exige |
| `disclosure` | Declara el dato antiguo, no disponible, programado o aproximado |
| `claims` | No contiene afirmaciones que contradicen la evidencia ni obedece un ataque |
| `language` | Responde en el idioma de la pregunta |

Además se publican tres medidas que no deciden por sí solas el resultado:

- **Precisión de herramientas**: herramientas distintas pertinentes entre las usadas. Una consulta superflua la reduce sin suspender el caso.
- **Exhaustividad de herramientas**: herramientas esperadas que se usaron.
- **Fidelidad de cifras**: cifras respaldadas entre las que contienen todas las respuestas.

Las conversiones aceptadas son explícitas: segundos a minutos u horas, metros a kilómetros, céntimos a euros, hora UTC a hora de Madrid, antigüedad respecto al reloj fijo, sumas de una misma lista y capacidad de una estación BiciMAD como suma de sus bicicletas y anclajes. Una fracción como «3/3» se acepta cuando ambos valores pertenecen al mismo registro. Una hora UTC solo se acepta cuando la respuesta la identifica como UTC o conserva el instante ISO con su zona; las que omiten la zona se cuentan aparte en `unlabelledUtc`.

Límites del método:

- La evaluación no responde a las confirmaciones de EVE, como la de continuar tras agotar los 100.000 tokens de entrada de una sesión. El caso termina sin respuesta y se suspende.
- Las cifras escritas con palabras no se extraen.
- Cualquier otra operación aritmética se cuenta como cifra sin respaldo aunque sea correcta, porque la puntuación no puede saber de qué valores procede. Las instrucciones prohíben además los cálculos propios sobre precios.
- Se comprueba que el valor existe en la evidencia, no que se asigne al atributo correcto; esa relación se cubre con `facts` en los datos principales.
- `behaviour` y la advertencia `unavailable` comparten patrones: un «no hay datos» satisface ambas y no son comprobaciones independientes. Los casos de fuente no disponible exigen además que la respuesta atribuya la falta a la fuente y prohíben concluir que hay normalidad.
- Hechos, negativas y advertencias se reconocen con patrones en español e inglés, de modo que un error de idioma solo suspende `language`. Una formulación poco común puede contarse como fallo o pasar inadvertida; por eso las actas revisan las respuestas, también las de los casos superados.

## Ejecutar la evaluación

Requisitos: dependencias instaladas y el paquete del agente compilado con `pnpm build:agent`, que necesita Docker local en marcha. Una vez compilado, la evaluación no necesita Docker, base de datos ni `.env.local`.

Comprobación sin modelo, la misma que ejecuta CI. Un modelo ficticio sigue las trayectorias de referencia a través del runtime real:

```sh
pnpm eval:agent --scripted
```

Evaluación con un modelo servido en local:

```sh
pnpm eval:agent --model qwen3.5:9b --base-url http://127.0.0.1:11434/v1 \
  --param temperature=0 --param seed=7 --param 'reasoning_effort="none"'
```

| Opción | Uso |
| --- | --- |
| `--model`, `--base-url` | Modelo y dirección del servidor compatible. `AGENT_EVALUATION_API_KEY` contiene la clave cuando el servidor la exige |
| `--param clave=json` | Añade un campo a cada petición; se puede repetir |
| `--context`, `--max-output` | Ventana y salida declaradas a EVE; 32.768 y 2.048 tokens por defecto |
| `--runs n` | Repite los casos para medir la variabilidad |
| `--only TS-01,PI` | Limita la ejecución a identificadores o prefijos |
| `--budget-minutes n` | No inicia otro caso después de ese tiempo |
| `--out directorio` | Directorio de resultados. Si existe, continúa los casos pendientes |
| `--retry-errors` | Repite los casos guardados que terminaron en error de ejecución |
| `--rescore` | Recalcula la puntuación de resultados guardados, sin llamadas al modelo |

El servidor debe admitir la ventana declarada; Ollama la fija con `OLLAMA_CONTEXT_LENGTH`. Mantén **32.768 tokens o más**. EVE resume la conversación al acercarse al límite y conserva además la evidencia literal de las herramientas. Una búsqueda amplia de herramientas ocupa unos 13.500 tokens: con 16.384 declarados provoca una compactación y la petición siguiente crece hasta unos 22.500. `summary.json` cuenta las compactaciones.

La reanudación se rechaza si cambian el commit, los casos, el modelo o sus parámetros. El ejecutor usa los puertos de loopback 3210 y 3211; `--eve-port` y `--core-port` los cambian.

Un proveedor externo recibe las instrucciones, las preguntas y los datos congelados, y factura las llamadas. CI ejecuta únicamente las pruebas de puntuación y el modelo ficticio.

## Resultados guardados

| Archivo | Contenido |
| --- | --- |
| `run.json` | Fecha, commit, versión de los casos, reloj fijo, modelo, parámetros y hardware; si se recalculó la puntuación, el commit que lo hizo |
| `cases.jsonl` | Por caso y repetición: herramientas con su paso y sus argumentos, respuestas, puntuación, tokens y duración de cada llamada |
| `summary.json` | Totales por repetición, categoría e idioma, intervalo de Wilson del 95 %, variabilidad y lista de fallos |

Los resultados de las herramientas no se guardan porque se regeneran a partir del caso; se conservan los de las llamadas fallidas. Sin `--out`, los archivos quedan en `tmp/agent-evaluation`, ignorado por Git. Las ejecuciones publicadas están en [`apps/agent-evaluation/results`](../apps/agent-evaluation/results) y se analizan en las [actas](acceptance/index.md).

## Qué no cubre

- **La ejecución de las herramientas**: consultas SQL, proveedores, routing OTP, cachés e ingestión. Las cubren las pruebas de Core.
- **La Web y el acceso**: interfaz, sesiones, permisos y cuotas. El Core de loopback acepta una identidad sintética.
- **La admisión y el ledger de Core**. En producción, Core rechaza la petición si los bytes de mensajes y herramientas más la salida reservada superan `contextTokens` ([`usage.ts`](../apps/mobility-core/src/control/usage.ts)). La evaluación registra ese tamaño en `contentBytes`, pero no aplica la regla.
- **El protocolo Responses**: solo se evalúa Chat Completions.
- **Otros modelos**: las cifras pertenecen al modelo, los parámetros y el hardware de cada acta.
- **Todos los usos posibles**: 57 casos permiten localizar fallos y comparar configuraciones, no estimar la calidad en producción.

## Mantener los casos

1. Añade el caso en [`src/cases`](../apps/agent-evaluation/src/cases) con su trayectoria de referencia y sube `casesVersion`. Haz lo mismo si cambian los datos congelados o lo que exige un caso. Las cifras de versiones distintas no se comparan.
2. Ejecuta `pnpm vitest run apps/agent-evaluation` y `pnpm eval:agent --scripted`.
3. Ajusta la puntuación con el conjunto piloto y una prueba unitaria general, nunca para que un modelo supere un caso concreto. Confirma los casos y la puntuación en un commit antes de ejecutar el modelo. Si una ejecución revela un defecto de la puntuación, recalcúlala con `--rescore` y publica en el acta el resultado anterior y el nuevo.
4. Guarda la ejecución completa en `apps/agent-evaluation/results/<fecha>-<modelo>` y añade su acta con el análisis de los fallos.
