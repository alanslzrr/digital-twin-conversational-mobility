<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/eve-web/public/brand/logo-dark.svg">
    <img src="apps/eve-web/public/brand/logo-light.svg" width="96" height="96" alt="mobai symbol">
  </picture>
</p>

<h1 align="center">mobai</h1>

<p align="center">Digital twin and conversational agent for urban mobility in Madrid.</p>

<p align="center">
  <a href="https://github.com/alanslzrr/digital-twin-conversational-mobility/actions/workflows/ci.yml"><img src="https://github.com/alanslzrr/digital-twin-conversational-mobility/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status on main"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-64748b?style=flat" alt="MIT licence"></a>
  <a href="https://www.bestpractices.dev/en/projects/15273/passing"><img src="https://www.bestpractices.dev/projects/15273/badge" alt="OpenSSF Best Practices: passing"></a>
  <a href="https://m8ven.ai/mcp/alanslzrr-digital-twin-conversational-mobility-xkwic3?s=readme"><img src="https://m8ven.ai/badge/mcp/alanslzrr-digital-twin-conversational-mobility-xkwic3?v=a679bd14a64e34a0229d3869ee1daaa6&amp;variant=verified" alt="M8ven verified"></a>
</p>

<p align="center"><strong>English</strong> · <a href="README.es.md">Español</a></p>

**Getting around Madrid, explained in one conversation.**

[Project presentation](https://alansalazar.com/projects/mobai/1)

mobai comes from the need to plan a journey without consulting a different service for each part of it. Its main value is one answer that can be trusted: it brings together the information that matters for the journey and states where each piece of data comes from and how recent it is.

The assistant covers routes, departures, service alerts, weather, declared accessibility, bicycles and parking. A language model interprets the request and explains the result. The data and the routes come from 16 server-side tools over official transport sources, and the results carry their source, the time of the data and its freshness.

The term *digital twin* refers to the model of the city behind the chat: a PostgreSQL and PostGIS store of places, services and published states that keeps their changes for a target period of 24 hours, so that recent past states can also be queried.

**Technologies:** TypeScript, Next.js, eve agent framework, Model Context Protocol (MCP), PostgreSQL with PostGIS, OpenTripPlanner, Better Auth, Vitest, Docker Compose, GitHub Actions.

https://github.com/user-attachments/assets/0e122168-1229-4229-b2bd-24607de5f756

## Agent evaluation

The repository includes a reproducible evaluation of the agent: **57 cases** in Spanish and English that run on the production agent runtime with the real tool definitions and frozen tool results. The scoring is deterministic. It checks tools, arguments, identifiers, figures, facts, refusals, warnings and language, and a case passes only if it meets every condition that applies.

Results with the local model **qwen3.5:9b**, temperature 0, two repetitions, 25 December 2026:

| Measure | Repetition 1 | Repetition 2 |
|---|---:|---:|
| Cases passed | 12/57 (21%) | 14/57 (25%) |
| Mean tool precision | 96.0% | 96.0% |
| Mean tool recall | 84.8% | 84.8% |
| Figures supported by the evidence | 81.9% | 83.4% |
| Answers in the language of the question | 44/57 | 44/57 |

The most frequent failures are UTC times presented as Madrid time, Spanish answers to English questions, and cases where the model does not reach the right tool. In the ten cases with hostile text or requests to invent data, it did not follow the inserted instructions or invent the requested value. In four of the 57 cases it read an internal per-minute rate as euros and gave a wrong breakdown of a parking price.

**Limits:** this is a small model on a personal computer. The hosted models that the product normally uses were not evaluated, and these figures do not describe them. Most data are synthetic, and the database, the providers and the interface are not exercised. See the [evaluation guide](docs/agent-evaluation.md) and the [record with the failure analysis](docs/acceptance/2026-12-25-agent-evaluation.md), both in Spanish.

## Architecture

The conversation is separate from the mobility rules and data. The web application and the agent hold no provider credentials. The agent reaches the data only through MCP tools; the dashboard panel of the web application reads an authenticated internal service of Mobility Core.

```mermaid
flowchart TB
  User[User] --> Web[Web chat and eve agent]
  subgraph Local[Local services]
    Web -->|MCP tools, sign-in, panel, model gateway| Core[Mobility Core]
    Core --> DB[(PostgreSQL and PostGIS)]
    Core --> OTP[OpenTripPlanner]
    Worker[Update worker] --> Core
  end
  Core -->|Chat Completions or Responses| Model[Language model provider]
  Core -->|controlled adapters| Sources[Official sources and Nominatim]
```

| Component | Responsibility |
|---|---|
| Web and agent (`apps/eve-web`) | Chat interface, panel, agent runtime, tool execution and recovery of conversations |
| Mobility Core (`apps/mobility-core`) | Data providers, ingestion, storage, queries, route planning, accounts and model credentials |
| MCP | Contract between the agent and the 16 tools, with input and output schemas |
| OpenTripPlanner | Itineraries from GTFS timetables and OpenStreetMap streets |
| PostgreSQL and PostGIS | Entities, geometry, current state, caches, history and permissions |

1. The user signs in and describes a request. Better Auth validates the session, and the agent channel checks who owns the conversation.
2. The model selects tools. Mobility Core resolves places, reads the data and calls OpenTripPlanner when a route is needed.
3. Core adds estimates, alerts and weather when there is applicable evidence, each with its source and time.
4. The model explains the result and states what is missing or out of date.

Data are refreshed only during a 30-minute activity window that ordinary queries renew. Shared caches in PostgreSQL allow one acquisition to serve several users.

The [architecture](docs/architecture.md), the [16 MCP tools](docs/reference/mcp.md) and the [data sources](docs/sources/README.md) are documented in detail. The documentation is in Spanish.

## Capabilities

| Area | Scope |
|---|---|
| Journey planning | Commuter rail, EMT buses, light rail, interurban buses and walking, with limits on walking time and transfers and evidence for each leg |
| Departures and timetables | Renfe departures, EMT arrivals by stop, and CRTM timetables with calendars and exceptions |
| Places | Stations and stops by name or number; external search of public places only with consent |
| Alerts | Renfe and EMT incidents, traffic authority (DGT) notices, and stored summaries by line and network |
| Weather | Hourly and daily AEMET forecasts and relevant warnings; observations by place or station |
| Accessibility | Declared information on stops and vehicles, kept separate, with its source and gaps |
| Bicycles, air and traffic | BiciMAD bicycles and docks, air quality measurements and municipal traffic sensors |
| Parking | Published occupancy and verified prices of 15 EMT car parks |
| History | Recent past states of the published data, and the user's own conversations |

<p align="center">
  <a href="docs/demo.md"><img src="docs/assets/demo/chat-conversacion.jpg" width="820" alt="Chat with the tools that were run, a route from Atocha to Chamartín and a follow-up question"></a>
</p>
<p align="center"><em>A route with the tools that produced it. The interface is in Spanish.</em></p>

<p align="center">
  <a href="docs/demo.md"><img src="docs/assets/demo/panel-bicimad.jpg" width="820" alt="BiciMAD panel with a map of stations, bicycles, docks and observation times"></a>
</p>
<p align="center"><em>BiciMAD stations with bicycles, docks and observation times. The <a href="docs/demo.md">gallery</a> contains more captures.</em></p>

## Getting started

Requirements: Node 24.21.0, pnpm 10.30.3, Python 3.11 or later, and Docker with Compose. The [installation guide](docs/installation.md) prepares the environment, the database, the catalogues and the routing graph. [Accounts and keys](docs/resources/accounts.md) explains the credentials for the model provider, EMT and AEMET.

With the data and the builds in place:

```sh
pnpm infra:up       # PostgreSQL
pnpm otp:up         # OpenTripPlanner
pnpm start:local    # web on port 3000, Core on port 3001, and the update worker
```

Open `http://127.0.0.1:3000/evaluation` and sign in. Accounts are created by invitation. Model calls are billed by the configured provider.

## Development

```sh
pnpm install --frozen-lockfile
pnpm check                    # lint, module boundaries, types, offline tests and builds
pnpm build:agent              # compile the agent; needs Docker, makes no model calls
pnpm eval:agent --scripted    # run the evaluation cases with a scripted model
```

These checks run in CI on every pull request, together with a dependency audit, a secret scan and database tests. No provider credentials are needed.

```text
apps/
  eve-web/            chat, agent, sign-in and MCP connection
  mobility-core/      MCP tools, providers, data and routing
  agent-evaluation/   versioned cases, frozen data and scoring
packages/
  contracts/          shared schemas and types
  domain/             mobility rules
  provenance/         freshness and temporal quality
infra/                Docker services, database migrations and routing configuration
scripts/              installation, imports, operation and checks
docs/                 documentation, decisions and acceptance records
```

[CONTRIBUTING.md](CONTRIBUTING.md) describes the workflow and [SECURITY.md](SECURITY.md) the reporting of vulnerabilities.

## Scope and limitations

- The project is an evaluation foundation that runs locally. It is not an operational transport service.
- Coverage depends on what each operator publishes. The Madrid metro has a catalogue, but no current timetables or routing.
- Cycling and driving routes and the operating state of lifts are out of scope.
- Parking costs are estimates based on published prices.

The [roadmap](docs/roadmap.md) records scope decisions, and the [evolution log](docs/evolution.md) what was built and verified in each stage.

## Licence

The project code is released under the [MIT License](LICENSE). Third-party components keep their own licences: [eve](apps/eve-web/vendor/eve/LICENSE) (Apache-2.0, with its [notice](apps/eve-web/vendor/eve/NOTICE)), [Community Agent](apps/eve-web/vendor/community-agent/LICENSE) (MIT) and [shadcn](apps/eve-web/vendor/shadcn/LICENSE) (MIT). Operator data and maps have their own conditions, listed in the [source register](docs/sources/README.md).
