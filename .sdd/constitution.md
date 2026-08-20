# Constitution — Prueba Técnica Full Stack CarbonBox

Reglas no negociables del proyecto. Todo plan/tarea se valida contra estos artículos.

## Art. 0 — Funcional > perfecto
El sistema debe correr end-to-end (subir CSV → worker → resultados en UI) antes de
refinar arquitectura. "No funciona end-to-end" es red flag de penalización severa.

## Art. 1 — Clean Architecture estricta
Capas y dirección de dependencias: `presentation → application → domain`,
`infrastructure → application/domain`. `domain/` no importa nada externo
(ni Prisma, ni Fastify, ni AWS SDK). Prohibido Prisma dentro de controllers o rutas.

## Art. 2 — CQRS
Escrituras = `{Action}{Entity}Command` + `...CommandHandler`.
Lecturas = `{Action}{Entity}Query` + `...QueryHandler`.
Commands/Queries inmutables, construidos con `static create(...)`.

## Art. 3 — Either, sin try/catch en controllers
Todo handler retorna `Promise<Either<DomainError, TResult>>`.
Controllers no llevan try/catch: los errores no manejados suben al error handler
centralizado de Fastify. Los errores de dominio son clases tipadas con `code`.

## Art. 4 — DDD
Aggregate root `Upload` con invariantes en la propia entidad (transiciones de estado).
Value objects (`UploadStatus`, `FileName`, `Amount`, `ActivityDate`) validan en `create()`.
Interfaces de repositorio en `domain/`, implementaciones Prisma en `infrastructure/`,
con mappers explícitos dominio ↔ persistencia. Nada de exponer modelos Prisma hacia afuera.

## Art. 5 — Dependency Injection (Awilix)
Todo se resuelve por contenedor Awilix con `asClass(...).singleton()` / `scoped()`.
Prohibido instanciar dependencias con `new` dentro de handlers o importar singletons.
Puertos (`IMessagePublisher`, `IFileStorage`) registrados por env: `localstack` | `local`.

## Art. 6 — Adaptadores intercambiables (AWS real vs local)
Mensajería y storage se consumen SIEMPRE por interfaz de dominio/aplicación.
Implementaciones: `SqsMessagePublisher`/`S3FileStorage` (LocalStack, por defecto en dev)
y `InMemoryMessagePublisher`/`LocalFileStorage` (fallback sin Docker).
Cambiar de una a otra = 1 variable de entorno, 0 cambios de código de negocio.

## Art. 7 — TypeScript estricto
`strict: true`, sin `any` salvo bordes justificados y comentados. Sin `@ts-ignore`.
DTOs explícitos entre capas; nunca se filtra el tipo de Prisma a presentation.

## Art. 8 — Config por entorno
Convict + `.env` por ambiente, `.env.example` versionado, cero secretos en el repo.
Nada de `process.env` disperso: solo el módulo `config/`.

## Art. 9 — Honestidad documentada
`USO-DE-IA.md` (obligatorio) y sección "Limitaciones conocidas" en el README.
Lo que no se implemente se documenta con razón + qué se haría con más tiempo.

## Art. 10 — Commits atómicos
Un commit por unidad lógica, mensaje descriptivo (Conventional Commits).
Sin menciones a IA/Claude en los mensajes de commit (la IA se documenta en USO-DE-IA.md).

## Art. 11 — Un solo tema: oscuro
No hay toggle light/dark ni `dark:` variants. La app tiene **un único tema oscuro**,
moderno y minimalista, definido con CSS variables en `globals.css` y consumido por
Tailwind/shadcn. Prohibido hardcodear colores hex en componentes: solo tokens.

## Art. 12 — Espejo del repo real, simplificado a escala de prueba
Se replican las convenciones de `carbonbox-backend` (naming, `static create()`,
campos privados `#`, `Dependencies` como type, Either, controllers finos, rutas con
`schema` Fastify, módulos DI por contexto). Se OMITE deliberadamente lo que no aporta
puntos en 4 h: `@carbonbox/domain` (paquete privado → shared kernel propio),
autenticación/permissions/decorators, `AuditMetadata`, command/query buses con
registries y auto-discovery, multi-DB. Cada omisión se documenta en el README.
