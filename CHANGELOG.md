# Changelog

Resumen de entregas del código de mobai. Las releases de datos/grafo siguen su [procedimiento de routing](docs/routing-releases.md).

## 0.2.0 — en preparación

Landing pública en `/`, con acceso protegido en `/evaluation`, ejemplos sintéticos aislados, recorrido animado bidireccional, logos locales transparentes y demo histórica bajo demanda. ES/EN, tema y marca compartidos. Next.js 16.4.6 en ambas aplicaciones, y Better Auth, SDK MCP, zod, Undici y dependencias transitivas en versiones corregidas para resolver los avisos de la auditoría de dependencias.

Metadatos nativos OpenTelemetry de EVE sobre eventos existentes y waterfall de conversaciones propias, con búsqueda, plegado e inspector. Migración aditiva 0023, captura apagada por defecto y correcciones de correlación/errores de modelo/esquema de dirección. Sin duplicar eventos o consumo, nuevos proveedores ni despliegue. No publicada.

Corregido el histórico del panel, que dejaba de mostrarse al pasar el cursor por la gráfica. Recharts 3.11.3, Shiki 4.8.2 y Streamdown 2.8.4.

Evaluación reproducible del agente con 57 casos, respuestas congeladas y puntuación determinista. [Procedimiento](docs/agent-evaluation.md) y [resultados con un modelo local](docs/acceptance/2026-12-25-agent-evaluation.md).

[Notas completas, actualización, seguridad y límites de validación](docs/releases/v0.2.0.md) · [Landing #62](https://github.com/alanslzrr/digital-twin-conversational-mobility/issues/62) · [Trazas #69](https://github.com/alanslzrr/digital-twin-conversational-mobility/issues/69).

## 0.1.1 — en preparación

Interfaz unificada del panel, acceso, diálogos y chat oficial: tema raíz compartido, fuentes locales, controles consistentes, grids adaptables, movimiento reducido y restauración de foco móvil. Sin cambios de contratos, datos, proveedores ni autenticación. No publicada.

[Notas completas, actualización, seguridad y límites de validación](docs/releases/v0.1.1.md) · [Issue #57](https://github.com/alanslzrr/digital-twin-conversational-mobility/issues/57).

## 0.1.0 — 2026-10-07

Primera entrega de evaluación local: chat EVE autenticado, dieciséis herramientas MCP de Mobility Core, planificación OpenTripPlanner, histórico temporal, panel y telemetría propia. Incluye guías de instalación, uso, contribución y seguridad; no habilita un servicio público.

[Notas completas, seguridad, compatibilidad y validación](docs/releases/v0.1.0.md).
