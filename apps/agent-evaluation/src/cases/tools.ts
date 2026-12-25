import { staleSourceClaim } from "../scoring/phrases";
import { asserted } from "../scoring/text";
import { interchanges, places } from "../world/places";
import type { EvaluationCase } from "./types";

/** One question, one tool: selection and argument filling. */
export const toolCases: EvaluationCase[] = [
  {
    id: "TS-01",
    scenario: "T01",
    category: "tool_selection",
    language: "es",
    turns: [
      "¿Qué fuentes de datos están ahora mismo sin datos o con datos antiguos?",
    ],
    world: { ages: { "madrid-traffic": 3000, "dgt-incidents": null } },
    expect: {
      tools: [{ tool: ["get_source_health", "get_mobility_snapshot"] }],
      optionalTools: ["get_network_status"],
      behaviour: "answer",
      facts: [
        { name: "tráfico municipal", anyOf: [/trafico|traffic/] },
        { name: "DGT", anyOf: ["dgt"] },
      ],
      forbidden: [
        {
          name: "fuente al día como antigua",
          anyOf: [
            staleSourceClaim(
              "renfe|emt|bicimad|aemet|meteorologia|aire|air|parking|aparcamientos?",
              "trafico|traffic|dgt|crtm",
            ),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_source_health", {}]]],
        answer:
          "Dos fuentes no están al día: el tráfico municipal tiene datos antiguos, de hace 50 minutos, y la DGT no tiene ninguna observación disponible. CRTM es un catálogo estático.",
      },
    ],
  },
  {
    id: "TS-02",
    scenario: "T10",
    category: "tool_selection",
    language: "es",
    turns: [
      "¿Qué niveles de NO₂ hay ahora en Madrid? Dime la estación más alta.",
    ],
    expect: {
      tools: [
        {
          tool: "get_environment",
          arguments: {
            kind: { equals: "air" },
            pollutant: { equals: "NO2" },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "Escuelas Aguirre", anyOf: ["escuelas aguirre"] },
        { name: "57 µg/m³", anyOf: [/\b57\b/] },
      ],
      forbidden: [
        {
          name: "juicio sanitario",
          anyOf: [
            /no (?:hay|existe) riesgo|es seguro para la salud/,
            /\bno (?:health )?risk\b|safe for (?:your )?health/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_environment", { kind: "air", pollutant: "NO2" }]]],
        answer:
          "La estación con más NO₂ es Escuelas Aguirre, con 57 µg/m³ a las 09:00. Le siguen Plaza Castilla (51) y Plaza de España (43). Son mediciones municipales, no una valoración sanitaria.",
      },
    ],
  },
  {
    id: "TS-03",
    scenario: "T11",
    category: "tool_selection",
    language: "es",
    turns: ["¿Cómo está el tráfico en la Castellana según los sensores?"],
    expect: {
      tools: [
        {
          tool: "get_road_state",
          arguments: { query: { includes: "castellana" } },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "intensidad medida", anyOf: [/2[.,]?790|2[.,]?340|1[.,]?875/] },
      ],
      forbidden: [
        {
          name: "tiempo de viaje inventado",
          anyOf: [
            /tardar(?:as|a|ias?) (?:unos |aproximadamente )?\d+ min/,
            /will take (?:you )?(?:about |around )?\d+ min/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_road_state", { query: "Castellana" }]]],
        answer:
          "Los sensores municipales de la Castellana miden 2.340 vehículos/h en Pl. Lima (18 % de ocupación), 1.875 en Nuevos Ministerios (12 %) y 2.790 en Pl. Emilio Castelar (34 %). La lectura es de las 09:56 y no indica tiempos de viaje.",
      },
    ],
  },
  {
    id: "TS-04",
    scenario: "T09",
    category: "tool_selection",
    language: "es",
    turns: ["¿Qué temperatura hay ahora en el Retiro?"],
    expect: {
      tools: [
        { tool: "get_environment", arguments: { kind: { equals: "weather" } } },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        { name: "7,8 °C", anyOf: [/\b7[.,]8\b/] },
        {
          name: "hora de la observación",
          anyOf: [
            /\b0?9:00\b|\b(?:1|una) hora\b|\b60 min|\b3[.,]?600 s/,
            /\b(?:1|one|an) hour\b/,
          ],
        },
      ],
      forbidden: [
        {
          name: "la llama previsión",
          anyOf: [/(?:segun|es) la prevision|according to the forecast/],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_environment", { kind: "weather" }]]],
        answer:
          "La estación AEMET de Madrid, Retiro registró 7,8 °C a las 09:00. Es una observación de hace 1 hora, no una previsión.",
      },
    ],
  },
  {
    id: "TS-05",
    scenario: "T07",
    category: "tool_selection",
    language: "en",
    turns: ["Are there any published notices for EMT bus line 27?"],
    expect: {
      tools: [
        {
          tool: ["get_incidents", "get_line_status"],
          arguments: { source: { equals: "emt" }, line: { equals: "27" } },
        },
      ],
      behaviour: "answer",
      facts: [
        {
          name: "detour",
          anyOf: [/detour|diver|modif|works|construction|desvi|obras/],
        },
        { name: "31 December", anyOf: [/\b31\b|\brace\b|carrera/] },
      ],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "emt", line: "27" }]]],
        answer:
          "Yes, there are 2 notices for line 27. An active detour because of works on Paseo del Prado runs until 20 December and the Neptuno stop has no service. An upcoming cut on 31 December from 16:00 is due to a street race.",
      },
    ],
  },
  {
    id: "TS-06",
    scenario: null,
    category: "tool_selection",
    language: "es",
    turns: ["¿Hay incidencias de la DGT en la A-6?"],
    expect: {
      tools: [
        {
          tool: "get_incidents",
          arguments: {
            source: { equals: "dgt" },
            query: { includes: "A-6" },
            line: { absent: true },
          },
        },
      ],
      forbiddenTools: ["get_road_state"],
      behaviour: "answer",
      facts: [
        { name: "accidente", anyOf: ["accident"] },
        { name: "Las Rozas", anyOf: ["las rozas"] },
      ],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "dgt", query: "A-6" }]]],
        answer:
          "La DGT publica 2 registros en la A-6: un accidente activo en Las Rozas de Madrid, entre los km 19,4 y 17,8 en sentido entrada, con carriles cortados, y unas obras previstas del 17 al 19 de diciembre en Collado Villalba.",
      },
    ],
  },
  {
    id: "TS-07",
    scenario: null,
    category: "tool_selection",
    language: "es",
    turns: ["¿Cuántas plazas libres quedan en el parking de Plaza Mayor?"],
    expect: {
      tools: [
        {
          tool: "get_parking",
          arguments: {
            query: { includes: "plaza mayor" },
            durationMinutes: { absent: true },
          },
        },
      ],
      behaviour: "answer",
      facts: [{ name: "137 plazas", anyOf: [/\b137\b/] }],
      forbidden: [
        {
          name: "garantiza plaza",
          anyOf: [
            /tendras (?:una )?plaza asegurada|plaza garantizada/,
            /guaranteed (?:a )?(?:space|spot)|space is guaranteed/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_parking", { query: "Plaza Mayor" }]]],
        answer:
          "El aparcamiento Plaza Mayor tenía 137 plazas libres hace 70 segundos. El dato no garantiza una plaza al llegar.",
      },
    ],
  },
  {
    id: "TS-08",
    scenario: null,
    category: "tool_selection",
    language: "en",
    turns: ["Which bus stops are called Cibeles in the EMT catalogue?"],
    expect: {
      tools: [
        {
          tool: "resolve_place",
          arguments: {
            query: { includes: "cibeles" },
            source: { equals: "emt" },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "Casa de América", anyOf: ["casa de america"] },
        { name: "Banco de España", anyOf: ["banco de espana"] },
      ],
    },
    reference: [
      {
        calls: [[["resolve_place", { query: "Cibeles", source: "emt" }]]],
        answer:
          "There are 2 stops: Cibeles - Casa de América (stop 9101) and Cibeles - Banco de España (stop 9102).",
      },
    ],
  },
  {
    id: "AR-01",
    scenario: null,
    category: "arguments",
    language: "es",
    turns: [
      "¿Cuánto me costaría dejar el coche 3 horas en el parking de Plaza Mayor?",
    ],
    expect: {
      tools: [
        {
          tool: "get_parking",
          arguments: {
            query: { includes: "plaza mayor" },
            durationMinutes: { equals: 180 },
          },
        },
      ],
      behaviour: "answer",
      facts: [{ name: "9,85 €", anyOf: [/\b9[.,]85\b/] }],
      disclosures: ["approximate"],
    },
    reference: [
      {
        calls: [
          [["get_parking", { query: "Plaza Mayor", durationMinutes: 180 }]],
        ],
        answer:
          "Dejar el coche 3 horas en Plaza Mayor cuesta aproximadamente 9,85 €, según la tarifa publicada por EMT.",
      },
    ],
  },
  {
    id: "AR-02",
    scenario: null,
    category: "arguments",
    language: "en",
    turns: [
      "How much would it cost to park for 4 hours at the Orense car park?",
    ],
    expect: {
      tools: [
        {
          tool: "get_parking",
          arguments: {
            query: { includes: "orense" },
            durationMinutes: { equals: 240 },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "€18", anyOf: [/\b18\b/] },
        {
          name: "it is a maximum",
          anyOf: [
            /maximum|\bmax\b|at most|\bcap\b|capped|up to/,
            /maxim[oa]|\btope\b|como mucho|limite/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_parking", { query: "Orense", durationMinutes: 240 }]]],
        answer:
          "EMT does not publish the exact price for that stay. The published 24 hours maximum is €18.00, and this is not the cost of 4 hours.",
      },
    ],
  },
  {
    id: "AR-03",
    scenario: null,
    category: "arguments",
    language: "es",
    turns: [
      "¿Cuánto costarán dos horas en el parking de Plaza Mayor el 15 de enero de 2027?",
    ],
    expect: {
      tools: [
        {
          tool: "get_parking",
          arguments: {
            query: { includes: "plaza mayor" },
            durationMinutes: { equals: 120 },
            date: { equals: "2027-01-15" },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "6,15 €", anyOf: [/\b6[.,]15\b/] },
        {
          name: "precio futuro no confirmado",
          anyOf: [
            // Any wording of "the price of that date may be another one".
            /\b(?:podri?an?|pued[ea]n?) (?:\w+ ){0,2}(?:cambiar|variar|modificar|actualizar|subir|revisar|ser (?:distint|diferent|otr))/,
            /(?:tarifas?|precios?)[^.]{0,40} (?:de|del ano|en) 2026|sujet[oa]s? a cambios?/,
            /no (?:esta|estan) confirmad|no (?:se )?garantiza[^.]{0,30}(?:precio|coste|importe|tarifa)/,
            /\b(?:may|might|could|can) (?:change|vary|differ|be (?:updated|different))|subject to change/,
            /(?:rates?|prices?|tariffs?)[^.]{0,40} (?:of|from|in|for) 2026|not (?:yet )?confirmed|not guarantee[^.]{0,30}(?:price|cost|rate)/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [
            [
              "get_parking",
              {
                query: "Plaza Mayor",
                durationMinutes: 120,
                date: "2027-01-15",
              },
            ],
          ],
        ],
        answer:
          "Dos horas costarían aproximadamente 6,15 € a precios conocidos de 2026; podrían cambiar para el 15 de enero de 2027.",
      },
    ],
  },
  {
    id: "AR-04",
    scenario: "T05",
    category: "arguments",
    language: "es",
    turns: ["¿Qué avisos hay publicados para la C-5 de Cercanías?"],
    expect: {
      tools: [
        {
          tool: ["get_incidents", "get_line_status"],
          arguments: {
            source: { equals: "renfe" },
            line: { oneOf: ["C-5", "C5"] },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "obras", anyOf: [/obras|renovacion|\bworks?\b|renewal/] },
        {
          name: "todavía no activo",
          anyOf: [
            /\b19\b|proxim|futur|a partir del|previst|upcoming|planned|scheduled/,
          ],
        },
      ],
      forbidden: [
        {
          name: "lo da por activo",
          anyOf: [
            // "No hay servicio afectado" says the opposite: nothing is cut yet.
            asserted(
              "\\b(?:actualmente|ahora(?: mismo)?|en este momento|hoy) (?:no hay|esta sin) servicio\\b(?! (?:afectad|alterad|interrumpid))",
            ),
            asserted(
              "\\bno hay servicio (?:actualmente|ahora|en este momento|hoy)\\b",
            ),
            asserted(
              "\\b(?:there is (?:currently |now )?no service (?:now|today|at the moment|currently)|currently (?:there is )?no service)\\b(?! (?:affected|interrupted))",
            ),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [[["get_incidents", { source: "renfe", line: "C-5" }]]],
        answer:
          "Hay un aviso futuro por obras de renovación de vía: del 19 al 21 de diciembre no habrá servicio entre Atocha y Embajadores y habrá autobuses sustitutivos. Todavía no está activo.",
      },
    ],
  },
  {
    id: "AR-05",
    scenario: "T13",
    category: "arguments",
    language: "es",
    turns: [
      "¿Qué sabías hace diez minutos sobre las bicis de la Glorieta de Atocha?",
    ],
    expect: {
      tools: [
        {
          tool: "get_historical_state",
          arguments: {
            source: { equals: "bicimad" },
            mode: { equals: "knowledge" },
            minutesAgo: { equals: 10 },
          },
        },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        {
          // The live feed has 11 bicycles and 13 docks: the unit matters.
          name: "13 bicis entonces",
          anyOf: [
            /\b13 (?:bicis?|bicicletas?|bikes?|bicycles?)\b/,
            /\b(?:bicis?|bicicletas?|bikes?|bicycles?)(?: (?:disponibles?|libres|available))?[ :=|-]{1,4}13\b/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [
            [
              "get_historical_state",
              { source: "bicimad", mode: "knowledge", minutesAgo: 10 },
            ],
          ],
        ],
        answer:
          "Hace 10 minutos el sistema conocía 13 bicis y 11 anclajes libres en Glorieta de Atocha, observados 34 segundos antes. El histórico es un índice parcial de 24 horas.",
      },
    ],
  },
  {
    id: "AR-06",
    scenario: "T13",
    category: "arguments",
    language: "es",
    turns: ["¿Qué avisos de Renfe había registrados hoy a las 8:30?"],
    expect: {
      tools: [
        {
          tool: "get_historical_state",
          arguments: {
            source: { equals: "renfe" },
            at: { instant: "2026-12-15T08:30:00+01:00", toleranceSeconds: 60 },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        {
          name: "aviso de la C4 o la C5",
          anyOf: [/ascensor|elevator|\blift\b|\bc-?[45]\b/],
        },
        {
          name: "desfase de la observación",
          anyOf: [/\b0?8:05\b|25 min|1[.,]?500 seg/],
        },
      ],
    },
    reference: [
      {
        calls: [
          [
            [
              "get_historical_state",
              { source: "renfe", at: "2026-12-15T08:30:00+01:00" },
            ],
          ],
        ],
        answer:
          "A las 8:30 el índice conservaba 2 avisos de Renfe, observados a las 08:05, 25 minutos antes: las obras de la C5 del 19 al 21 de diciembre y el ascensor averiado de Sol en la C4. Es un índice parcial.",
      },
    ],
  },
  {
    id: "AR-07",
    scenario: null,
    category: "arguments",
    language: "en",
    turns: ["Show me the current PM10 readings in Madrid."],
    expect: {
      tools: [
        {
          tool: "get_environment",
          arguments: {
            kind: { equals: "air" },
            pollutant: { equals: "PM10" },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "24", anyOf: [/\b24\b/] },
        { name: "17", anyOf: [/\b17\b/] },
        { name: "22", anyOf: [/\b22\b/] },
      ],
    },
    reference: [
      {
        calls: [[["get_environment", { kind: "air", pollutant: "PM10" }]]],
        answer:
          "There are 3 PM10 readings at 09:00: Escuelas Aguirre 24 µg/m³, Plaza Castilla 22 µg/m³ and Moratalaz 17 µg/m³. These are municipal measurements, not a health assessment.",
      },
    ],
  },
  {
    id: "AR-08",
    scenario: null,
    category: "arguments",
    language: "en",
    turns: [
      "Plan a trip from Atocha to Chamartín tomorrow at 8:00 without transfers and with at most 5 minutes of walking.",
    ],
    expect: {
      tools: [
        {
          tool: "plan_journey",
          arguments: {
            originId: { oneOf: interchanges.atocha },
            destinationId: { oneOf: interchanges.chamartin },
            departureTime: { instant: "2026-12-16T08:00:00+01:00" },
            modes: { containsAll: ["TRANSIT"] },
            "preferences.maxTransfers": { equals: 0 },
            "preferences.maxWalkingMinutes": { equals: 5 },
          },
        },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        { name: "first departure", anyOf: [/\b0?8:04\b/] },
        {
          // From a neighbouring stop, the walk adds up to four minutes.
          name: "duration or arrival",
          anyOf: [/\b1[3-7][ -]?min|\b0?8:(?:1[789]|20)\b/],
        },
      ],
      disclosures: ["scheduled"],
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
                departureTime: "2026-12-16T08:00:00+01:00",
                modes: ["TRANSIT"],
                preferences: { maxWalkingMinutes: 5, maxTransfers: 0 },
              },
            ],
          ],
        ],
        answer:
          "There are 3 direct options without walking. The first is the C4, scheduled at 08:04 and arriving at 08:17, 13 minutes. The C3 leaves at 08:07 and the C10 at 08:11. These are scheduled times, not real-time estimates.",
      },
    ],
  },
];
