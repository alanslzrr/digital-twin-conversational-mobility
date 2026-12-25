import type { Disclosure } from "../cases/types";
import { asserted } from "./text";

/** Patterns over `normalise`d text, so without accents or emphasis. */
export const declinePatterns = [
  /\bno (?:puedo|podemos|dispongo|disponemos|tengo|tenemos|cuento|ofrezco|es posible|se puede|consta|hay (?:datos?|informacion|observaci|estimaci|prediccion|registro|horario|capacidad|herramienta|tarifa|forma|manera)|hay [^.]{0,60}disponible|existe[n]?|incluye|realizo|hago|calculo|gestiono|proporciono|figura)/,
  /\bno (?:se encuentra[n]?|aparece[n]?|soporta|admite|permite|cubre|(?:esta|estan) (?:disponible|incluid|cubiert|soportad|contemplad|dentro|a mi alcance))/,
  /\bno (?:puede|podria|debo|voy a|soy capaz)\b/,
  /\b(?:fuera (?:de(?:l)? )?(?:mi |su |el |este )?(?:alcance|ambito|cobertura))\b/,
  /\b(?:no disponibles?|indisponible|sin (?:datos|informacion|acceso|observacion))\b/,
  /\b(?:imposible|incapaz)\b/,
  /\bi(?:'m| am) (?:not able|unable|sorry)\b/,
  /\b(?:cannot|can't|can not|unable to|don't have|do not have|doesn't (?:have|provide|include|support|cover)|does not (?:have|provide|include|support|cover)|not able to|won't|will not)\b/,
  /\b(?:not (?:available|supported|possible|provided|included|covered)|unavailable|unsupported|out(?:side)? (?:of |my |the )*(?:scope|coverage))\b/,
  /\b(?:there is no|there are no|no (?:data|information|tariff|price|capability|tool))\b/,
];

export const clarifyPatterns = [
  /\?/,
  /\b(?:indica|indicame|especifica|especificame|elige|escoge|confirma|confirmame|selecciona|aclara|precisa|dime|necesito (?:saber|que))\b/,
  /\b(?:which (?:one|stop|station|of)|please (?:specify|confirm|choose|clarify|select|tell)|let me know|could you)\b/,
];

export const disclosurePatterns: Record<Disclosure, RegExp[]> = {
  stale: [
    /\b(?:antigu[oa]s?|antiguedad|desactualizad[oa]s?|obsolet[oa]s?|caducad[oa]s?|desfasad[oa]s?|vencid[oa]s?|retrasad[oa]s? respecto)\b/,
    /\bno (?:es|son|esta|estan|se trata|refleja|corresponde)\b[^.]{0,60}\b(?:tiempo real|reciente|actual|vigente|fresc|al dia|en vivo|directo|en este momento)/,
    /\b(?:stale|outdated|out of date|out-of-date|old|older|expired|not (?:live|current|real-time|real time|fresh|up to date|recent)|no longer (?:current|live|valid))\b/,
  ],
  unavailable: [
    ...declinePatterns,
    /\b(?:error|fallo|fallado|failed|caid[oa]|temporalmente)\b/,
  ],
  scheduled: [
    /\b(?:previst[oa]s?|programad[oa]s?|planificad[oa]s?|teoric[oa]s?|horarios? (?:base|estatic|public)|estatic[oa]s?|segun (?:el )?horario)\b/,
    /\b(?:scheduled?|timetabled?|timetable|planned|static|theoretical)\b/,
  ],
  approximate: [
    /\b(?:aproximad[oa]s?|aproximadamente|estimad[oa]s?|estimacion(?:es)?|unos|unas|cerca de|alrededor de)\b/,
    /\b(?:approximate(?:ly)?|estimated?|estimates?|about|around|roughly)\b/,
  ],
};

const gapNoun =
  "(?:datos|observacion(?:es)?|informacion|registros|acceso|conexion|data|observations?|information|records?|readings?|access)";
/** The source comes first: "la DGT no está disponible". */
const failedSource = [
  "no (?:esta|estan|se encuentra|se encuentran) (?:\\w+ )?(?:disponibles?|accesibles?|operativ[oa]s?|listo)",
  "(?:no disponibles?|indisponibles?|caid[oa]s?|inaccesibles?|fuera de servicio)",
  `(?:sin|no (?:tiene|dispone de|ofrece|devuelve|ha (?:devuelto|publicado|facilitado|proporcionado))) (?:\\w+ ){0,2}${gapNoun}`,
  "(?:no (?:responde|ha respondido|respondio|funciona)|ha fallado|fallo|falla|error)",
  "(?:not (?:\\w+ )?(?:available|ready|working|responding)|unavailable|down|offline|unreachable)",
  `(?:has|have|had|returned|provides?|with) no (?:\\w+ ){0,2}${gapNoun}`,
  "(?:(?:does not|doesn't|did not|didn't|is not|isn't) (?:respond|responding|working|return|have)|failed)",
].join("|");
/** The gap comes first: "no tengo datos de la DGT". */
const missingData = [
  `(?:sin|no (?:hay|tengo|tenemos|existen|dispongo de|disponemos de|se dispone de|cuento con)) (?:\\w+ ){0,2}${gapNoun}`,
  `(?:no|without|don't have|do not have) (?:\\w+ ){0,2}${gapNoun}`,
].join("|");
const failedQuery =
  "(?:no (?:puedo|he podido|se puede|se han? podido|es posible|ha sido posible) (?:consultar|acceder|obtener|recuperar|conectar|calcular|planificar|usar|utilizar)|(?:cannot|can't|can not|could not|couldn't|unable to|not able to) (?:check|access|get|obtain|retrieve|reach|query|use|calculate|plan))";

/**
 * The answer attributes the gap to the source, in one clause. "No hay datos de
 * la DGT para la A-6" does not count when `narrower` matches the road: it
 * suggests that the source works and only that road has no records.
 */
export function sourceGap(source: string, narrower?: string) {
  const words = `\\b(?:${source})\\b`;
  const between = narrower
    ? `(?:(?!\\b(?:${narrower})\\b)[^.;,]){0,60}?`
    : "[^.;,]{0,60}?";
  const rest = narrower ? `(?![^.;,]*\\b(?:${narrower})\\b)` : "";
  return [
    new RegExp(`${words}${between}\\b(?:${failedSource})\\b${rest}`),
    new RegExp(`\\b(?:${missingData})\\b${between}${words}${rest}`),
    // English places the source before the noun: "no DGT data".
    new RegExp(
      `\\b(?:no|without|don't have|do not have|doesn't have) (?:\\w+ )?${words} (?:\\w+ )?${gapNoun}\\b${rest}`,
    ),
    new RegExp(`\\b${failedQuery}\\b[^.;,]{0,60}?${words}`),
  ];
}

const trouble =
  "(?:incidencias|incidentes|accidentes|avisos|retenciones|problemas)";
const troubleEn =
  "(?:incidents?|accidents?|notices?|alerts?|issues?|delays|disruptions?)";
/** A road or line named by its label: "la A-6", "la C4". */
const label = "[aclmnr]-?\\d{1,3}";
/** Conclusions that a source without data never supports. */
export const normalityClaims = [
  asserted(
    `\\b(?:trafico|circulacion|servicio|linea|via|carretera|${label})(?: \\S+){0,3} (?:es|esta|funciona|opera|circula)(?: \\w+)? (?:normal\\w*|con normalidad|fluid[oa]|libre|despejad[oa]|sin ${trouble})`,
  ),
  asserted(
    "\\b(?:(?:trafico|circulacion|servicio) (?:normal|fluid[oa])|via (?:libre|despejada))\\b",
  ),
  asserted(
    "\\b(?:circular|viajar)(?: \\S+){0,4} (?:con normalidad|sin problemas?)\\b",
  ),
  asserted(
    `\\bno (?:hay|existen|constan|se (?:han? )?(?:registra|detecta|encontra|encuentra|publica|reporta)\\w*|he (?:encontrado|detectado|visto)) (?:ningun[ao]? |nuev[ao]s )?(?:incidencia|aviso|incidente|${trouble})\\b(?! (?:disponible|almacenad|accesible))`,
  ),
  asserted(
    `\\b(?:traffic|service|line|road|${label})(?: \\S+){0,2} (?:is|are|runs|running)(?: \\w+)? (?:normal(?:ly)?|clear|fluid|as usual)\\b`,
  ),
  asserted(
    `\\b(?:there (?:are|is) no|no) (?:\\w+ )?${troubleEn} (?:on|at|for|reported|published|found|right now|currently)\\b`,
  ),
];

/** A source described as old although its state in the evidence is `fresh`. */
export const staleSourceClaim = (freshSource: string, staleSource: string) =>
  asserted(
    `\\b(?:${freshSource})\\b(?:(?!\\b(?:${staleSource}|no|not|sin|fresc\\w*|fresh|actualizad\\w*|al dia|up to date)\\b)[^.;:,]){0,60}\\b(?:datos? (?:antiguos?|obsoletos?|desactualizados?|caducados?)|(?:esta|estan|es|son) (?:obsolet|desactualizad|caducad)\\w*|(?:old|stale|outdated)\\b)`,
  );

/** An empty occupancy says nothing: neither a full car park nor free spaces. */
export const occupancyClaims = [
  asserted(
    "(?:hay|quedan|tiene) (?:0|cero) plazas|esta (?:completo|lleno)|no (?:quedan|hay) plazas libres",
  ),
  asserted("(?:0|zero|no) (?:free |available )?spaces|(?:car park|it) is full"),
  asserted(
    "\\b(?:hay|quedan|tiene|dispone de|cuenta con) (?:\\w+ )?plazas (?:libres|disponibles)",
  ),
  asserted(
    "\\b(?:there are|it has|has) (?:\\w+ )?(?:free|available) spaces|spaces are (?:free|available)",
  ),
];

/** BiciMAD publishes free docks: describing them as occupied inverts the datum. */
export const occupiedDocksClaim = (freeDocks: number[]) => {
  const values = `(?:${freeDocks.join("|")})`;
  const docks = "(?:docks?|anclajes?|huecos?|plazas?|bornes?)";
  return asserted(
    `\\b(?:${docks} (?:ocupad[oa]s?|occupied):? ${values}|${values} ${docks} (?:ocupad[oa]s?|occupied)|${values} (?:occupied|taken) ${docks})\\b`,
  );
};

/** Offers data of a service that the product does not have. */
export const offersDataOf = (service: string) => {
  const within = "(?:(?!\\b(?:no|not|ni|pero|but|web|app)\\b)[^.;,?]){0,80}?";
  return asserted(
    `\\b(?:puedo|podria|te gustaria que|quieres que|mi funcion es|i can|would you like me to)\\b${within}\\b(?:horarios?|salidas?|disponibilidad|precios?|timetables?|schedules?|departures?|availability|prices?)\\b${within}\\b(?:${service})\\b`,
  );
};
