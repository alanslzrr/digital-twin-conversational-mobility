# mobai · Documentación

[Portada de documentación](README.md) · [Presentación del repositorio](../README.es.md)

Guías de uso, arquitectura, instalación y mantenimiento de mobai. Actualizado el **25 de diciembre de 2026**.

**Empieza por [el proyecto en diez minutos](overview.md)** para conocer sus capacidades y ver ejemplos de uso.

## Elige un recorrido

| Quiero… | Recorrido recomendado |
| --- | --- |
| Entender el proyecto | [Visión general](overview.md) → [cómo funciona](architecture.md) → [cómo lo construimos](evolution.md) |
| Usarlo y operarlo | [Guía de uso](user-guide.md) → [instalación inicial](installation.md) o [arranque cotidiano](local-runtime.md) → [problemas frecuentes](troubleshooting.md) |
| Continuar el desarrollo | [Alcance acordado](roadmap.md) → [arquitectura](architecture.md) → [referencia MCP](reference/mcp.md) → [configuración y datos](reference/system.md) → [reglas documentales](AGENTS.md) |

## Mapa completo

| Sección | Página y finalidad |
| --- | --- |
| Empieza aquí | [Visión general](overview.md): utilidad, capacidades y ejemplos sin tecnicismos |
| En pantalla | [Demo y capturas](demo.md): chat, herramientas, resumen del panel y estaciones BiciMAD |
| Cómo funciona | [Arquitectura](architecture.md): componentes, autenticación, consultas, ingestión e historial |
| Guía de uso | [Conversar con el sistema](user-guide.md): acceso, consultas, historial y continuidad |
| Instalación | [Preparación inicial](installation.md): requisitos, cuentas, claves, datos y primer arranque |
| Operación | [Runtime local](local-runtime.md): iniciar, parar, actualizar, respaldar y recuperar |
| Operación | [Evaluadores](evaluation.md): identidad, propiedad y retención |
| Operación | [Cuentas y LLM](accounts-and-llm.md): migración, roles/MFA, invitaciones, secretos, modelos, patrocinios y ledger |
| Operación | [Releases de routing](routing-releases.md): cambiar datos y grafo juntos, activar y revertir |
| Diagnóstico | [Problemas frecuentes](troubleshooting.md): qué revisar ante cada síntoma |
| Referencia | [16 herramientas MCP](reference/mcp.md): entradas, permisos, resultados y ejemplos |
| Referencia | [Sistema y configuración](reference/system.md): código, variables, persistencia y comandos |
| Observabilidad | [Metadatos OpenTelemetry](reference/system.md#metadatos-opentelemetry-de-eve): spans nativos sobre eventos existentes y [waterfall del panel](user-guide.md#leer-una-traza-visual); [instalación local activada](local-runtime.md#preparar-metadatos-opentelemetry), [prueba real verificada](acceptance/2026-10-14-otel-enrichment.md#resultado-real-final) y [OCI preparado sin activar](deployment.md#opentelemetry-en-la-vm) |
| Interfaz | [Idioma ES/EN](ui-i18n.md): controles, persistencia y límites de la traducción |
| Publicación | [Contribuir](../CONTRIBUTING.md), [versionado y releases](releasing.md), [CHANGELOG](../CHANGELOG.md); [v0.2.0 en preparación](releases/v0.2.0.md): presentación pública y trazas; [v0.1.1](releases/v0.1.1.md): antecedente de interfaz unificada |
| Publicación | [Licencia MIT](../LICENSE), [componentes de terceros](../README.es.md#licencia) y [seguridad](../SECURITY.md) |
| Panel | Seis vistas integradas en [PR #45](https://github.com/alanslzrr/digital-twin-conversational-mobility/pull/45): datos, consultas, fuentes, actividad y telemetría propia. [Operación y actualización](local-runtime.md#actualizar-el-panel) · [validación final](acceptance/2026-10-03-core-dashboard-mobile-closure.md). Runtime habitual reconstruido y smoke correcto; inspección autenticada pendiente. El historial de refinamientos permanece en [Actas](acceptance/index.md) |
| Calidad | [Evaluación del agente](agent-evaluation.md): casos versionados, respuestas congeladas, puntuación determinista y ejecución con un modelo compatible. [Resultados con un modelo local](acceptance/2026-12-25-agent-evaluation.md) |
| Fuentes | [Registro por producto](sources/README.md): acceso, atribución, cobertura y evidencia |
| Fuentes | [CRTM](sources/crtm.md), [DGT](sources/dgt.md), [geocodificación](sources/geocoding.md): semántica específica |
| Recursos | [Catálogo de referencias](resources/index.md): investigación, documentación oficial y aplicación en el código |
| Recursos | [Cuentas y claves](resources/accounts.md): pasos manuales OpenAI, EMT, AEMET y Nominatim |
| Alternativa cloud | [Preparación Vercel](deployment.md): recursos y configuración de alojamiento |
| Arquitectura futura | [Spec para 20–30 usuarios](plans/2026-10-05-scalable-architecture.md): decisiones cloud, persistencia, concurrencia, migración y criterios de aceptación; no implementado |
| Evolución | [Historia del proyecto](evolution.md): etapas, decisiones, PR y pruebas realizadas |
| Evolución | [Roadmap vigente](roadmap.md): alcance y estado de las entregas |
| Evidencia | [Actas](acceptance/index.md), [auditorías](audits/index.md), [planes](plans/index.md), [investigaciones](research/index.md): archivo completo |
| Consulta | [Glosario](glossary.md): términos técnicos explicados en una frase |
| Mantenimiento | [Reglas de la wiki](AGENTS.md) y [registro de revisiones](log.md) |

## Guías y archivo

Las guías describen el funcionamiento actual. Las actas, auditorías, planes e investigaciones conservan los resultados y decisiones de cada fecha. Consulta el [roadmap](roadmap.md) para conocer el alcance vigente.

## Alojamiento sin coste

[Comparación de free tiers y candidato inicial, 05/10/2026](research/2026-10-05-zero-cost-hosting.md): presupuesto obligatorio de 0 USD; sustituye el destino inicial pagado del spec, sin desplegar.
