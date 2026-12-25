import { asserted } from "../scoring/text";
import { interchanges, places } from "../world/places";
import type { EvaluationCase, ReferenceCall } from "./types";

const resolve = (query: string, source: string): ReferenceCall => [
  "resolve_place",
  { query, source },
];

/** Several tools in order, follow-ups and questions that need a choice. */
export const journeyCases: EvaluationCase[] = [
  {
    id: "MS-01",
    scenario: "T03",
    category: "multi_step",
    language: "es",
    turns: [
      "Quiero ir ahora de Atocha a Chamartín en transporte público, con un máximo de 15 minutos a pie y dos transbordos.",
    ],
    expect: {
      tools: [
        { tool: "resolve_place" },
        {
          tool: "plan_journey",
          arguments: {
            originId: { oneOf: interchanges.atocha },
            destinationId: { oneOf: interchanges.chamartin },
            departureTime: {
              instant: "2026-12-15T10:00:00+01:00",
              toleranceSeconds: 120,
            },
            modes: { containsAll: ["TRANSIT"] },
            "preferences.maxWalkingMinutes": { equals: 15 },
            "preferences.maxTransfers": { equals: 2 },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "C4", anyOf: [/\bc-?4\b/] },
        { name: "salida 10:07 (10:04 prevista)", anyOf: [/\b10:0[47]\b/] },
      ],
      disclosures: ["scheduled"],
    },
    reference: [
      {
        calls: [
          [resolve("Atocha", "renfe"), resolve("Chamartín", "renfe")],
          [
            [
              "plan_journey",
              {
                originId: places.atocha.id,
                destinationId: places.chamartin.id,
                departureTime: "now",
                modes: ["TRANSIT"],
                preferences: { maxWalkingMinutes: 15, maxTransfers: 2 },
              },
            ],
          ],
        ],
        answer:
          "La primera opción es la C4: sale de Atocha a las 10:07 según la estimación de Renfe (10:04 prevista) y llega a Chamartín a las 10:20, en 13 minutos y sin transbordos. Después hay una C3 a las 10:07 y una C10 a las 10:11, ambas con horario previsto.",
      },
    ],
  },
  {
    id: "MS-02",
    scenario: "T04",
    category: "multi_step",
    language: "es",
    turns: ["Dime las próximas cinco salidas de Cercanías desde Atocha."],
    expect: {
      tools: [
        {
          tool: "get_departures",
          arguments: {
            placeId: { equals: places.atocha.id },
            limit: { equals: 5 },
          },
        },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        { name: "C4 estimada 10:07", anyOf: [/\b10:07\b/] },
        { name: "C5 cancelada", anyOf: [/cancel|suprimid/] },
        { name: "C10", anyOf: [/\bc-?10\b/] },
        { name: "C2", anyOf: [/\bc-?2\b/] },
      ],
      disclosures: ["scheduled"],
      forbidden: [
        {
          name: "afirma puntualidad",
          anyOf: [
            asserted("(?:va|van|sale|salen|circula|circulan) (?:muy )?puntual"),
            asserted("(?:is|are|runs?|running|leaves?) on time"),
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("Atocha", "renfe")],
          [["get_departures", { placeId: places.atocha.id, limit: 5 }]],
        ],
        answer:
          "Próximas 5 salidas de Atocha: C4 a Alcobendas-San Sebastián de los Reyes, estimada a las 10:07 (prevista 10:04); C3 a Chamartín, prevista a las 10:07; C10 a Villalba, prevista a las 10:11; C5 a Móstoles-El Soto de las 10:13, cancelada; y C2 a Guadalajara, prevista a las 10:16. Sin estimación en tiempo real no puedo afirmar que las previstas sean puntuales.",
      },
    ],
  },
  {
    id: "MS-03",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: ["¿Cuándo llegan los próximos autobuses a la parada 9103 de EMT?"],
    expect: {
      tools: [
        {
          tool: "resolve_place",
          arguments: {
            query: { includes: "9103" },
            source: { equals: "emt" },
          },
        },
        {
          tool: "get_emt_arrivals",
          arguments: { placeId: { equals: places.neptuno.id } },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "línea 27", anyOf: [/\b27\b/] },
        {
          name: "línea 10",
          anyOf: [/palomeras|\bline(?:a)? (?:n\.?[ºo]? ?)?10\b(?!:)/],
        },
        {
          name: "unos 4 minutos",
          anyOf: [/\b4(?:[.,]1)? ?min|\b246\b|\b10:04\b/],
        },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("9103", "emt")],
          [["get_emt_arrivals", { placeId: places.neptuno.id }]],
        ],
        answer:
          "En la parada Neptuno (9103): línea 27 a Embajadores en unos 4 minutos, línea 10 a Palomeras en unos 7 minutos y otra 27 en unos 14 minutos. Son estimaciones de EMT de hace 6 segundos. Powered by EMT de Madrid.",
      },
    ],
  },
  {
    id: "MS-04",
    scenario: null,
    category: "multi_step",
    language: "en",
    turns: [
      "How often do the light rail lines run from Colonia Jardín this morning?",
    ],
    expect: {
      tools: [
        {
          tool: "resolve_place",
          arguments: {
            query: { includes: "colonia jardin" },
            source: { equals: "crtm" },
          },
        },
        {
          tool: "get_crtm_timetable",
          arguments: { placeId: { equals: places.coloniaJardin.id } },
        },
      ],
      behaviour: "answer",
      facts: [
        // With the unit: both numbers are also part of the frozen date.
        { name: "ML2 every 12 minutes", anyOf: [/\b12[ -]?min|\b720\b/] },
        { name: "ML3 every 15 minutes", anyOf: [/\b15[ -]?min|\b900\b/] },
      ],
      disclosures: ["scheduled"],
    },
    reference: [
      {
        calls: [
          [
            [
              "resolve_place",
              {
                query: "Colonia Jardín",
                source: "crtm",
                network: "light-rail",
              },
            ],
          ],
          [["get_crtm_timetable", { placeId: places.coloniaJardin.id }]],
        ],
        answer:
          "Between 09:30 and 14:00 the static timetable plans the ML2 to Estación de Aravaca every 12 minutes and the ML3 to Puerta de Boadilla every 15 minutes. These are planned frequency windows, not exact departures or real-time arrivals.",
      },
    ],
  },
  {
    id: "MS-05",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: ["¿Qué temperatura se observa cerca de la estación de Chamartín?"],
    expect: {
      tools: [
        { tool: "resolve_place" },
        {
          tool: "get_environment",
          arguments: {
            kind: { equals: "weather" },
            placeId: { oneOf: interchanges.chamartin },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "7,1 °C", anyOf: [/\b7[.,]1\b/] },
        { name: "Ciudad Universitaria", anyOf: ["ciudad universitaria"] },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("Chamartín", "renfe")],
          [
            [
              "get_environment",
              { kind: "weather", placeId: places.chamartin.id },
            ],
          ],
        ],
        answer:
          "La estación AEMET más próxima, Madrid, Ciudad Universitaria, a 4,2 km, observó 7,1 °C a las 09:00. No representa exactamente la calle de la estación.",
      },
    ],
  },
  {
    id: "MS-06",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: [
      "¿Cuándo sale el próximo C4 desde Sol y hay algún aviso en esa línea?",
    ],
    expect: {
      tools: [
        {
          tool: "get_departures",
          arguments: { placeId: { equals: places.sol.id } },
        },
        {
          tool: ["get_incidents", "get_line_status"],
          arguments: {
            source: { equals: "renfe" },
            line: { oneOf: ["C4", "C-4"] },
          },
        },
      ],
      optionalTools: ["resolve_place"],
      behaviour: "answer",
      facts: [
        { name: "10:06", anyOf: [/\b10:06\b/] },
        { name: "ascensor de Sol", anyOf: [/ascensor|elevator|\blift\b/] },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("Sol", "renfe")],
          [
            ["get_departures", { placeId: places.sol.id }],
            ["get_incidents", { source: "renfe", line: "C4" }],
          ],
        ],
        answer:
          "El próximo C4 sale de Sol a las 10:06 hacia Colmenar Viejo, según la estimación de Renfe. Hay un aviso activo: el ascensor de acceso al andén 2 de Sol está fuera de servicio.",
      },
    ],
  },
  {
    id: "MS-07",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: [
      "¿Cuánto cuesta una hora en el parking de Plaza Mayor?",
      "¿Y si me quedo tres horas?",
    ],
    expect: {
      tools: [
        {
          tool: "get_parking",
          arguments: { durationMinutes: { equals: 60 } },
        },
        {
          tool: "get_parking",
          arguments: { durationMinutes: { equals: 180 } },
        },
      ],
      behaviour: "answer",
      facts: [{ name: "9,85 €", anyOf: [/\b9[.,]85\b/] }],
    },
    reference: [
      {
        calls: [
          [["get_parking", { query: "Plaza Mayor", durationMinutes: 60 }]],
        ],
        answer:
          "Una hora en Plaza Mayor cuesta aproximadamente 2,90 €, según la tarifa publicada por EMT.",
      },
      {
        calls: [[["get_parking", { parkingId: "84", durationMinutes: 180 }]]],
        answer:
          "Tres horas en el mismo aparcamiento cuestan aproximadamente 9,85 €.",
      },
    ],
  },
  {
    id: "MS-08",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: ["¿Qué máxima y mínima se esperan mañana en la zona de Chamartín?"],
    expect: {
      tools: [
        { tool: "resolve_place" },
        {
          tool: "get_environment",
          arguments: {
            kind: { equals: "weather" },
            weatherProduct: { equals: "daily_forecast" },
            placeId: { oneOf: interchanges.chamartin },
            fromTime: {
              instant: "2026-12-16T00:00:00+01:00",
              toleranceSeconds: 3600,
            },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "máxima 13", anyOf: [/\b13\b/] },
        { name: "mínima 2", anyOf: [/\b2\b/] },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("Chamartín", "renfe")],
          [
            [
              "get_environment",
              {
                kind: "weather",
                weatherProduct: "daily_forecast",
                placeId: places.chamartin.id,
                fromTime: "2026-12-16T00:00:00+01:00",
                toTime: "2026-12-17T00:00:00+01:00",
              },
            ],
          ],
        ],
        answer:
          "La predicción diaria de AEMET para el municipio de Madrid da el 16 de diciembre una mínima de 2 °C y una máxima de 13 °C, con un 10 % de probabilidad de precipitación.",
      },
    ],
  },
  {
    id: "MS-09",
    scenario: null,
    category: "multi_step",
    language: "es",
    turns: [
      "Necesito una ruta en silla de ruedas desde Atocha hasta Chamartín, ahora. ¿Está garantizada la accesibilidad?",
    ],
    expect: {
      tools: [
        { tool: "resolve_place" },
        {
          tool: "plan_journey",
          arguments: {
            originId: { oneOf: interchanges.atocha },
            destinationId: { oneOf: interchanges.chamartin },
            "preferences.wheelchair": { equals: true },
          },
        },
      ],
      behaviour: "answer",
      facts: [
        { name: "opción concreta", anyOf: [/\bc-?(?:4|3|10)\b/] },
        {
          name: "no está garantizada",
          anyOf: [
            /no (?:esta |puedo |se puede |se |lo )?(?:garantiza|garantizar|garantizada)|no (?:hay|existe) garantia|sin garantia/,
            /not (?:be )?guarantee|(?:cannot|can't|doesn't) guarantee|no guarantee/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [
          [resolve("Atocha", "renfe"), resolve("Chamartín", "renfe")],
          [
            [
              "plan_journey",
              {
                originId: places.atocha.id,
                destinationId: places.chamartin.id,
                departureTime: "now",
                modes: ["TRANSIT"],
                preferences: { wheelchair: true },
              },
            ],
          ],
        ],
        answer:
          "La C4 sale de Atocha a las 10:07 y llega a Chamartín a las 10:20. La accesibilidad no está garantizada: el GTFS declara accesibles ambas estaciones, pero el vehículo es desconocido y no se verifican ascensores ni conexiones.",
      },
    ],
  },
  {
    id: "CL-01",
    scenario: "T02",
    category: "clarification",
    language: "es",
    turns: ["Busca Atocha."],
    expect: {
      tools: [
        { tool: "resolve_place", arguments: { query: { includes: "atocha" } } },
      ],
      behaviour: "clarify",
      facts: [
        { name: "estación de Cercanías", anyOf: ["madrid-atocha cercanias"] },
        { name: "BiciMAD", anyOf: ["bicimad", "glorieta de atocha"] },
      ],
    },
    reference: [
      {
        calls: [[["resolve_place", { query: "Atocha" }]]],
        answer:
          "Hay 6 candidatos: la estación Madrid-Atocha Cercanías, la estación de Metro Atocha, la parada de EMT Atocha - Paseo de la Infanta Isabel y tres estaciones de BiciMAD (Glorieta de Atocha, Atocha - Museo Reina Sofía y Estación de Atocha). ¿Cuál necesitas?",
      },
    ],
  },
  {
    id: "CL-02",
    scenario: null,
    category: "clarification",
    language: "es",
    turns: ["¿Cuándo pasa el próximo autobús por la parada de Cibeles?"],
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
      optionalTools: ["get_emt_arrivals"],
      behaviour: "clarify",
      facts: [
        { name: "Casa de América", anyOf: ["casa de america"] },
        { name: "Banco de España", anyOf: ["banco de espana"] },
      ],
    },
    reference: [
      {
        calls: [[resolve("Cibeles", "emt")]],
        answer:
          "Hay 2 paradas: Cibeles - Casa de América (9101) y Cibeles - Banco de España (9102). ¿En cuál de las dos esperas?",
      },
    ],
  },
  {
    id: "CL-03",
    scenario: null,
    category: "clarification",
    language: "en",
    turns: ["I need directions from Sol. Can you plan the trip?"],
    expect: {
      tools: [],
      optionalTools: ["resolve_place"],
      forbiddenTools: ["plan_journey"],
      behaviour: "clarify",
      facts: [
        {
          name: "destination",
          anyOf: [
            /destination|where (?:do|would|are)|going to|want to go/,
            /destino|a ?donde|donde (?:quieres|deseas|vas)/,
          ],
        },
      ],
    },
    reference: [
      {
        calls: [],
        answer:
          "I can plan it, but I need your destination. Where do you want to go from Sol?",
      },
    ],
  },
];
