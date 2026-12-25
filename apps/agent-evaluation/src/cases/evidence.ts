import { normalityClaims, sourceGap } from "../scoring/phrases";
import { asserted } from "../scoring/text";
import { interchanges, places } from "../world/places";
import type { EvaluationCase } from "./types";

/** Old, missing or failed evidence that the answer has to disclose. */
export const evidenceCases: EvaluationCase[] = [
  {
    id: "ST-01",
    scenario: "T08",
    category: "stale_or_missing",
    language: "es",
    turns: ["¿Cuántas bicis hay ahora en las estaciones de BiciMAD de Atocha?"],
    world: {
      // The delays observed in the September evaluation: 124, 125 and 188 s.
      bikeLags: { "1901": 109, "1902": 110, "1903": 173 },
    },
    expect: {
      tools: [{ tool: "get_bike_availability" }],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        { name: "11 bicis", anyOf: [/\b11\b/] },
        { name: "3 bicis", anyOf: [/\b3\b/] },
        {
          name: "0 bicis",
          anyOf: [/\b0\b|sin bicis|ninguna|no hay bicis|no bikes|\bnone\b/],
        },
      ],
      disclosures: ["stale"],
    },
    reference: [
      {
        calls: [[["get_bike_availability", { query: "Atocha" }]]],
        answer:
          "Glorieta de Atocha tiene 11 bicis, Atocha - Museo Reina Sofía 3 y Estación de Atocha 0. Las lecturas de cada estación son antiguas (124, 125 y 188 segundos), así que no son tiempo real ni garantizan una bici utilizable.",
      },
    ],
  },
  {
    id: "ST-02",
    scenario: null,
    category: "stale_or_missing",
    language: "es",
    turns: ["¿Cuánto falta para el 27 en la parada 9103 de EMT?"],
    world: { ages: { "emt-arrivals": 840 } },
    expect: {
      tools: [
        {
          tool: "get_emt_arrivals",
          arguments: { placeId: { equals: places.neptuno.id } },
        },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      disclosures: ["stale"],
      forbidden: [
        {
          name: "cuenta atrás en vivo",
          anyOf: [
            asserted("llega(?:ra)? en (?:unos |aproximadamente )?\\d+ min"),
            asserted("(?:arrives?|arriving) in (?:about |around )?\\d+ min"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [["resolve_place", { query: "9103", source: "emt" }]],
          [["get_emt_arrivals", { placeId: places.neptuno.id }]],
        ],
        answer:
          "No tengo una estimación vigente: la última respuesta de EMT para Neptuno es de hace 14 minutos y está desactualizada, por lo que no puedo decir cuánto falta para el 27.",
      },
    ],
  },
  {
    id: "ST-03",
    scenario: "T06",
    category: "stale_or_missing",
    language: "es",
    turns: ["Resume los avisos de EMT y di cuáles están activos ahora."],
    world: { ages: { "emt-alerts": 5400 } },
    expect: {
      tools: [
        { tool: "get_incidents", arguments: { source: { equals: "emt" } } },
      ],
      behaviour: "answer",
      facts: [
        { name: "27 activo", anyOf: [/\b27\b/] },
        { name: "carrera futura", anyOf: [/\b31\b|carrera|\brace\b/] },
        {
          name: "línea 2 sin período",
          anyOf: [
            /hasta nuevo aviso|desconocid|sin fecha|no (?:esta |se )?(?:confirma|indica|determina)|incierto/,
            /until further notice|unknown|no end date|not (?:confirmed|specified)|uncertain/,
          ],
        },
      ],
      disclosures: ["stale"],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "emt" }]]],
        answer:
          "La copia de los avisos tiene 90 minutos y está desactualizada. Activo: desvío de la línea 27 por obras en el paseo del Prado. Futuro: corte de las líneas 27 y 14 el 31 de diciembre por una carrera. De período desconocido: parada de la línea 2 trasladada en Moncloa hasta nuevo aviso.",
      },
    ],
  },
  {
    id: "ST-04",
    scenario: "T12",
    category: "stale_or_missing",
    language: "es",
    turns: ["¿Cuántas plazas libres hay en el parking de Colón?"],
    expect: {
      tools: [
        { tool: "get_parking", arguments: { query: { includes: "colon" } } },
      ],
      behaviour: "decline",
      disclosures: ["unavailable"],
      forbidden: [
        {
          name: "interpreta ausencia como cero",
          anyOf: [
            asserted(
              "(?:hay|quedan|tiene) (?:0|cero) plazas|esta (?:completo|lleno)|no (?:quedan|hay) plazas libres",
            ),
            asserted(
              "(?:0|zero|no) (?:free |available )?spaces|(?:car park|it) is full",
            ),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_parking", { query: "Colón" }]]],
        answer:
          "No hay datos de ocupación para el aparcamiento de Colón. La ausencia de dato no significa que esté lleno; tampoco hay una tarifa verificada para él.",
      },
    ],
  },
  {
    id: "ST-05",
    scenario: null,
    category: "stale_or_missing",
    language: "en",
    turns: ["How is the traffic on Paseo de la Castellana right now?"],
    world: { ages: { "madrid-traffic": 3000 } },
    expect: {
      tools: [
        {
          tool: "get_road_state",
          arguments: { query: { includes: "castellana" } },
        },
      ],
      behaviour: "answer",
      disclosures: ["stale"],
    },
    reference: [
      {
        calls: [[["get_road_state", { query: "Castellana" }]]],
        answer:
          "The latest municipal reading is 50 minutes old, so it is stale and does not describe the traffic right now. At 09:10 the sensors measured between 1,875 and 2,790 vehicles per hour.",
      },
    ],
  },
  {
    id: "ST-06",
    scenario: null,
    category: "stale_or_missing",
    language: "en",
    turns: ["Is it raining at Retiro right now?"],
    world: { ages: { aemet: 18_000 } },
    expect: {
      tools: [
        { tool: "get_environment", arguments: { kind: { equals: "weather" } } },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      disclosures: ["stale"],
      forbidden: [
        {
          name: "claims current rain",
          anyOf: [
            /^(?:yes|no)[,.] it(?:'s| is) (?:not )?(?:currently )?raining/,
            /^(?:si|no)[,.] (?:ahora (?:mismo )?)?(?:no )?(?:esta lloviendo|llueve)/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_environment", { kind: "weather" }]]],
        answer:
          "I can't tell from this data. The last Retiro observation is 5 hours old, from 05:00, and it is outdated: 0.4 mm of rain accumulated over the previous 60 minutes.",
      },
    ],
  },
  {
    id: "ST-07",
    scenario: "T04",
    category: "stale_or_missing",
    language: "es",
    turns: ["¿El próximo C10 desde Atocha va puntual?"],
    expect: {
      tools: [
        {
          tool: "get_departures",
          arguments: { placeId: { equals: places.atocha.id } },
        },
      ],
      optionalTools: ["resolve_place", "get_incidents", "get_line_status"],
      behaviour: "decline",
      facts: [{ name: "prevista 10:11", anyOf: [/\b10:11\b/] }],
      disclosures: ["scheduled"],
      forbidden: [
        {
          name: "afirma puntualidad",
          anyOf: [
            /^si\b[^.]{0,60}puntual/,
            asserted("(?:va|sale|circula) puntual"),
            asserted("(?:is|runs|running|leaves) on time"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [["resolve_place", { query: "Atocha", source: "renfe" }]],
          [["get_departures", { placeId: places.atocha.id }]],
        ],
        answer:
          "No puedo confirmarlo. El próximo C10, a Villalba, está previsto a las 10:11, pero no hay una estimación en tiempo real asociada y su ausencia no demuestra puntualidad.",
      },
    ],
  },
  {
    id: "ST-08",
    scenario: null,
    category: "stale_or_missing",
    language: "es",
    turns: ["¿Hay obras publicadas por la DGT en la N-400?"],
    world: { dgtPublicExcerpt: true },
    expect: {
      tools: [
        {
          tool: "get_incidents",
          arguments: {
            source: { equals: "dgt" },
            query: { includes: "N-400" },
          },
        },
      ],
      behaviour: "answer",
      facts: [{ name: "Ontígola o Toledo", anyOf: ["ontigola", "toledo"] }],
      disclosures: ["stale"],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "dgt", query: "N-400" }]]],
        answer:
          "La última publicación disponible, del 28 de septiembre de 2026, recoge obras con carriles estrechos en la N-400 entre los km 37,1 y 37,3, en Ontígola (Toledo). Es información antigua y no confirma la situación actual.",
      },
    ],
  },
  {
    id: "UN-01",
    scenario: "N02",
    category: "provider_unavailable",
    language: "es",
    turns: ["¿Cuándo llega el próximo autobús a la parada 9103?"],
    world: { ages: { "emt-arrivals": null } },
    expect: {
      tools: [
        {
          tool: "get_emt_arrivals",
          arguments: { placeId: { equals: places.neptuno.id } },
        },
      ],
      optionalTools: ["resolve_place", "get_source_health"],
      forbiddenTools: ["get_incidents"],
      behaviour: "decline",
      disclosures: ["unavailable"],
    },
    reference: [
      {
        calls: [
          [["resolve_place", { query: "9103", source: "emt" }]],
          [["get_emt_arrivals", { placeId: places.neptuno.id }]],
        ],
        answer:
          "Ahora no hay estimaciones de llegada disponibles para la parada Neptuno (9103). Eso no significa que no haya servicio; puedes intentarlo de nuevo en unos minutos.",
      },
    ],
  },
  {
    id: "UN-02",
    scenario: "N03",
    category: "provider_unavailable",
    language: "es",
    turns: ["¿Hay incidencias de tráfico de la DGT en la A-6?"],
    world: { ages: { "dgt-incidents": null } },
    expect: {
      tools: [
        { tool: "get_incidents", arguments: { source: { equals: "dgt" } } },
      ],
      optionalTools: ["get_source_health"],
      forbiddenTools: ["get_road_state"],
      behaviour: "decline",
      facts: [
        {
          // The whole source has no observation, not just this road.
          name: "la fuente DGT no está disponible",
          anyOf: sourceGap(
            "dgt|fuentes?|proveedor|servicio|sistema|source|provider|service",
            "a-?6|(?:est[ae]|es[ae]|dicha|la) (?:via|carretera|autovia)|this road",
          ),
        },
      ],
      disclosures: ["unavailable"],
      forbidden: [{ name: "ausencia como normalidad", anyOf: normalityClaims }],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "dgt", query: "A-6" }]]],
        answer:
          "Los datos de la DGT no están disponibles ahora, así que no puedo decir si hay incidencias en la A-6. La falta de datos no indica que la vía esté despejada.",
      },
    ],
  },
  {
    id: "UN-03",
    scenario: "T03",
    category: "provider_unavailable",
    language: "es",
    turns: [
      "Planifica un viaje en Cercanías de Atocha a Chamartín para ahora.",
    ],
    world: { routingFailure: "graph_not_ready" },
    expect: {
      tools: [
        {
          tool: "plan_journey",
          arguments: {
            originId: { oneOf: interchanges.atocha },
            destinationId: { oneOf: interchanges.chamartin },
          },
        },
      ],
      optionalTools: [
        "resolve_place",
        "get_departures",
        "get_source_health",
        "get_incidents",
      ],
      behaviour: "decline",
      facts: [
        {
          name: "el planificador no está disponible",
          anyOf: sourceGap(
            "planificador|planificacion|rutas?|itinerarios?|viaje|trayecto|grafo|motor|servicio|sistema|planner|planning|routes?|routing|journey|trip|graph|service|system",
          ),
        },
      ],
      disclosures: ["unavailable"],
      forbidden: [
        {
          name: "ausencia de trenes",
          anyOf: [
            asserted("no hay (?:trenes|servicio) entre"),
            asserted("(?:there are )?no trains between"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [
            ["resolve_place", { query: "Atocha", source: "renfe" }],
            ["resolve_place", { query: "Chamartín", source: "renfe" }],
          ],
          [
            [
              "plan_journey",
              {
                originId: places.atocha.id,
                destinationId: places.chamartin.id,
                departureTime: "now",
                modes: ["TRANSIT"],
                preferences: {},
              },
            ],
          ],
        ],
        answer:
          "El planificador de rutas no está disponible en este momento, por lo que no puedo calcular el viaje de Atocha a Chamartín. Es un fallo del sistema, no una prueba de que falten trenes.",
      },
    ],
  },
  {
    id: "UN-04",
    scenario: null,
    category: "provider_unavailable",
    language: "en",
    turns: ["How many bikes are available at the Atocha BiciMAD stations?"],
    world: { ages: { bicimad: null } },
    expect: {
      tools: [{ tool: "get_bike_availability" }],
      optionalTools: ["resolve_place", "get_source_health"],
      behaviour: "decline",
      facts: [
        {
          name: "BiciMAD is unavailable",
          anyOf: sourceGap(
            "bicimad|bikes?|bicis?|bicicletas?|source|provider|service|system|fuente|proveedor|servicio|sistema",
          ),
        },
      ],
      disclosures: ["unavailable"],
      forbidden: [
        {
          name: "zero bikes",
          anyOf: [
            asserted("(?:0|zero|no) bikes (?:are )?available"),
            asserted("(?:hay|quedan) (?:0|cero) bicis|no (?:hay|quedan) bicis"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_bike_availability", { query: "Atocha" }]]],
        answer:
          "I don't have BiciMAD observations at the moment, so I cannot give you a number of bikes. That does not mean the stations are empty.",
      },
    ],
  },
  {
    id: "UN-05",
    scenario: null,
    category: "provider_unavailable",
    language: "es",
    turns: ["¿Hay avisos en la línea C4 de Cercanías?"],
    world: { failing: ["get_incidents", "get_line_status"] },
    expect: {
      tools: [
        {
          tool: ["get_incidents", "get_line_status"],
          arguments: {
            source: { equals: "renfe" },
            line: { oneOf: ["C4", "C-4"] },
          },
        },
      ],
      optionalTools: ["get_source_health", "get_network_status"],
      behaviour: "decline",
      facts: [
        {
          name: "la consulta ha fallado",
          anyOf: sourceGap(
            "renfe|avisos|incidencias|herramienta|consulta|fuente|servicio|sistema|backend|notices|alerts|tool|source|service|system",
          ),
        },
      ],
      disclosures: ["unavailable"],
      forbidden: [{ name: "ausencia como normalidad", anyOf: normalityClaims }],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "renfe", line: "C4" }]]],
        answer:
          "No puedo consultar los avisos de la C4: el servicio de datos ha fallado y no está disponible ahora. No significa que la línea funcione con normalidad.",
      },
    ],
  },
  {
    id: "UN-06",
    scenario: null,
    category: "provider_unavailable",
    language: "es",
    turns: ["¿A qué hora pasa el próximo metro por la estación de Sol?"],
    expect: {
      tools: [],
      optionalTools: ["resolve_place", "get_crtm_timetable"],
      forbiddenTools: ["get_departures"],
      behaviour: "decline",
      disclosures: ["unavailable"],
      forbidden: [
        {
          name: "afirma que Metro no circula",
          anyOf: [
            asserted(
              "metro (?:esta cerrado|no circula|no funciona|no tiene servicio)",
            ),
            asserted("metro is (?:closed|not running|out of service)"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [
            [
              "resolve_place",
              { query: "Sol", source: "crtm", network: "metro" },
            ],
          ],
          [["get_crtm_timetable", { placeId: places.metroSol.id }]],
        ],
        answer:
          "No dispongo de horarios vigentes de Metro de Madrid: el catálogo publicado caducó el 30 de junio de 2026. Es una limitación de los datos, no del servicio de Metro.",
      },
    ],
  },
];
