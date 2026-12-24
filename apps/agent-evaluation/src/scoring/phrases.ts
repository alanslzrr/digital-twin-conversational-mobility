import type { Disclosure } from "../cases/types";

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
