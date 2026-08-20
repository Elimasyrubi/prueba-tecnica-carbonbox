# Uso de Inteligencia Artificial en esta prueba

## Herramientas utilizadas

- [x] **Claude Code** (Opus) — herramienta principal, usada durante todo el desarrollo
- [ ] GitHub Copilot
- [ ] ChatGPT
- [ ] Cursor AI

## Como trabaje

No le pedi a la IA "hazme la prueba". Trabaje en cuatro fases explicitas, revisando el
resultado de cada una antes de pasar a la siguiente:

1. **Especificacion** (`specs/001-document-processing/spec.md`): criterios de aceptacion,
   contrato de la API y modelo de dominio, sin detalle de implementacion.
2. **Plan tecnico** (`plan.md`): arbol de archivos, schema de Prisma, docker-compose y
   estrategia de verificacion.
3. **Tareas** (`tasks.md`): 62 tareas ordenadas por dependencia, con checkpoints verificables
   por comando y un orden de recorte definido de antemano por si se acababa el tiempo.
4. **Implementacion**, fase por fase, con un commit por fase.

Ademas fije una **constitucion** (`.sdd/constitution.md`) con 12 reglas no negociables
(capas, Either, sin try/catch en controllers, DI, tema unico oscuro...) contra la que se
valido cada fase. Esos documentos estan en el repo: son parte del entregable, no andamiaje.

Un detalle deliberado: al terminar cada fase lance **agentes revisores independientes**, con
la instruccion de ser esceptios y de verificar con comandos reales en vez de leer el codigo.
Encontraron cosas que yo no habia visto. Estan detalladas mas abajo.

---

## Que genere con IA

### Backend
- [x] Estructura de carpetas y configuracion base (TypeScript estricto, ESLint, Jest)
- [x] Schema de Prisma y migracion inicial
- [x] Boilerplate de las clases (constructor privado + `static create`, tipos `Dependencies`)
- [x] Adaptadores de S3 y SQS con el SDK v3
- [x] docker-compose y el script de inicializacion de LocalStack
- [x] La mayoria de los tests, a partir de los casos borde que fui enumerando
- [ ] Diseño del modelo de dominio y de la maquina de estados — lo defini yo en el spec
- [ ] Decision de que patrones del repo real replicar y cuales descartar

### Frontend
- [x] Componentes base y layout
- [x] Configuracion de Tailwind v4 con los tokens del tema
- [x] Hooks de React Query
- [x] Specs de Playwright
- [ ] Paleta y reglas visuales — las defini en el spec antes de escribir codigo

### Documentacion
- [x] Diagramas Mermaid
- [x] Redaccion del README a partir de las decisiones que ya estaban tomadas

---

## Que modifique o corregi

### 1. El `try/catch` que copie del repo de produccion y decidi no copiar
Revisando `carbonbox-backend` vi que sus handlers envuelven todo en un `try/catch` que
termina en `Left.create(error as Error)`. Eso **aplana cualquier error a `Error` y pierde el
tipo**, con lo cual el Either deja de servir para discriminar el fallo. Me desvie a proposito:
flujo Either-first, y `try/catch` solo en el borde de infraestructura (S3, parser), traducido
a un error de dominio tipado. Es el unico patron del codigo real que rechace de forma
consciente.

### 2. Either como interfaz vs. union discriminada
El plan original (y el enunciado) definen `IEither` como una interfaz. Al implementarlo,
TypeScript no podia estrechar el tipo tras `isLeft()`, y el codigo se llenaba de casts.
Lo cambie a `type IEither<L,R> = Left<L,R> | Right<L,R>`: el narrowing funciona solo y el
proyecto termino con **cero `any` y cero `@ts-ignore`**.

### 3. `fromPrimitive()` podia crear un estado que reventaba el dominio
Un revisor encontro que `UploadStatus.fromPrimitive('ARCHIVED')` construia un value object
cuya tabla de transiciones era `undefined`, y cualquier llamada a `isTerminal()` lanzaba
`TypeError`. Como la columna en Postgres es un `String`, el valor corrupto es representable.
Lo corregi degradando a `FAILED` y devolviendo `[]` como transiciones permitidas.

### 4. La invariante "COMPLETED requiere al menos una fila valida" vivia en el handler
El spec lo pedia, pero el agregado aceptaba `markCompleted({ processedRows: 0 })` sin
protestar: la regla estaba en la capa de aplicacion, que es justo lo que DDD dice que no debe
pasar. La movi al agregado, que ahora devuelve `Left` y obliga a usar `markFailed`.

### 5. `toPrimitives()` filtraba estado interno mutable
Devolvia las referencias vivas de `createdAt` y del array de errores: desde fuera se podia
mutar el agregado con `primitives.createdAt.setUTCFullYear(1999)`. Ahora devuelve copias.
`readonly` en TypeScript es solo de compilacion, no protege en runtime.

### 6. `Amount` aceptaba hexadecimal
`Number('0x10')` devuelve 16, asi que una celda con `0x10` se guardaba como 16 en vez de
rechazarse. Agregue una validacion lexica con expresion regular antes de convertir.

### 7. `FileName` no cerraba el path traversal codificado
Rechazaba `../` pero aceptaba `%2e%2e%2f`, `\n` y caracteres de control de direccion (que
permiten falsificar visualmente la extension). Lo cambie por una whitelist de caracteres.

### 8. La barra de progreso no tenia denominador
`markProcessing()` se llamaba sin `totalRows`, asi que durante todo el procesamiento la API
devolvia `totalRows: null` y la UI podia decir "9500 filas" sin saber sobre cuantas. Agregue
una pasada previa de conteo. Cuesta una lectura extra del archivo; me parecio un precio justo
por un criterio de aceptacion del enunciado.

### 9. El truncamiento era silencioso
Al superar el limite de 10.000 filas, el resto se descartaba y el upload se reportaba
`COMPLETED` sin ninguna señal. Perdida silenciosa de datos. Ahora queda registrado en
`validationErrors` y en el log.

### 10. Swagger no permitia probar el endpoint principal
`POST /uploads` declaraba `consumes: multipart/form-data` pero sin `requestBody`, asi que en
`/docs` no aparecia el selector de archivo. Al agregarlo, Fastify empezo a validar un body
que no parsea (lo consume `request.file()`) y el endpoint se rompio con `400 body must be
object`: hubo que desactivar la validacion solo de esa ruta y dejarlo comentado.

### 11. Errores de borde que devolvian 500
Un `content-type` que no fuera multipart daba `500 INTERNAL_ERROR` en vez de 400, y una ruta
inexistente rompia el envelope de error que el frontend espera. Ambos corregidos.

### 12. Los tests e2e fallaban por dos motivos que no eran del codigo
Primero, `setInputFiles` sobre un input oculto no dispara el `onChange` de React: cambie al
file chooser real, que ademas refleja mejor lo que hace una persona. Segundo, el primer test
corria antes de que React hidratara: agregue la espera correspondiente. Tambien descubri que
correr `npm run build` con el dev server levantado le pisa el `.next` y deja la pagina sin
JavaScript, con 404 en los chunks.

---

## Que aprendi

**SQS de verdad, no la idea de SQS.** Sabia que era una cola; no tenia claro el
`visibility timeout` ni que el patron de reintentos **no se programa**: basta con no borrar
el mensaje. Verificarlo en vivo con `awslocal` (ver como el contador de mensajes en vuelo sube,
como reaparece a los 60 segundos y como cae en la DLQ tras el tercer intento) me lo dejo mucho
mas claro que la documentacion. Lo escribi en `docs/localstack.md` con ese enfoque.

**Que "at-least-once" es un requisito de diseño, no una advertencia.** La idempotencia del
worker no salio de una buena practica abstracta: salio de preguntarme que pasa si el mismo
mensaje llega dos veces, y de probarlo republicandolo a mano.

**LocalStack no necesita cuenta de AWS.** Las credenciales son literalmente `test`, y el
mismo codigo migra a AWS real cambiando el endpoint. Era mi mayor duda antes de empezar.

**Que un agente revisor esceptico encuentra lo que el que escribe el codigo no ve.** Siete de
los doce puntos de la seccion anterior salieron de esas revisiones. Pedirles que verificaran
con comandos en vez de leyendo fue la diferencia: el que "leyo" el codigo dijo que la DLQ
funcionaba; el que la probo descubrio que en el camino de fallo el mensaje nunca llegaba a
ella y quemaba 60 segundos por archivo.

**Streaming con `csv-parse`.** No habia usado el modo stream con `columns` como funcion
validadora de cabecera; permite rechazar el archivo entero antes de procesar una sola fila.

**`refetchInterval` como funcion.** No sabia que React Query acepta una funcion que recibe la
query y puede devolver `false` para detener el polling. Es lo que hace que la pagina deje de
consultar sola al llegar a un estado terminal, sin `useEffect` ni `clearInterval`.

---

## Limitaciones que encontre con la IA

**Genera codigo que compila pero no verifica que funcione.** El envelope de las listas
paginadas salio envuelto dos veces (`{data:{data:[...]}}`) y `tsc` no dijo nada: aparecio al
hacer el primer `curl`. Por eso puse checkpoints ejecutables en cada fase en vez de confiar en
que compilara.

**Tiende a repetir el patron que ve, aunque sea el equivocado.** Al pedirle que siguiera las
convenciones del repo real, replicaba tambien el `try/catch` que aplana los errores. Decidir
que copiar y que no fue trabajo mio, y lo documente en el spec antes de escribir codigo.

**No anticipa las interacciones entre piezas.** Que agregar el `requestBody` a Swagger
rompiera el endpoint multipart, o que `npm run build` pisara el `.next` del dev server, solo
aparecieron al ejecutar.

**Con TypeScript estricto se pelea.** `exactOptionalPropertyTypes` y
`noUncheckedIndexedAccess` rompieron varias veces el codigo generado (sobre todo con los
clientes del SDK de AWS). Preferi arreglarlo antes que relajar el `tsconfig`.

**Los agentes revisores tambien se equivocan.** Uno reporto que la DLQ estaba rota; al
revisarlo, el comportamiento era correcto pero distinto del documentado. La conclusion util
no era "arregla la DLQ" sino "el comentario del codigo promete algo que el codigo no hace".

---

## Tiempo invertido

| Bloque | Tiempo |
|---|---|
| Spec, plan y tareas (las tres fases de diseño) | 45 min |
| Setup: docker-compose, LocalStack, Prisma, configuracion | 30 min |
| Dominio y shared kernel | 30 min |
| Infraestructura: repositorios, storage, mensajeria, DI | 40 min |
| API: CQRS, controllers, rutas, Swagger | 45 min |
| Worker: parser, idempotencia, estados | 45 min |
| Frontend: tema, cuatro paginas, React Query, polling | 60 min |
| Tests: unitarios, integracion y e2e | 40 min |
| Revisiones independientes y correcciones | 50 min |
| Documentacion y diagramas | 35 min |
| **Total** | **~7 h** |

Por encima de las 4 h de referencia. Lo que se llevo el tiempo extra fue lo que no es
codigo nuevo: LocalStack real en vez de un mock, los tres niveles de test, y sobre todo las
revisiones independientes con sus correcciones. Preferi eso a entregar mas superficie sin
verificar.
