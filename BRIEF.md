# BRIEF: colega-bot (nombre de trabajo)

> Documento de arranque para los agentes. Contiene el objetivo, las decisiones tomadas, la arquitectura, el plan por hitos y la metodología (ODD, RDD y flujo Git) integrada en cada parte. Las reglas operativas permanentes viven en `AGENTS.md`; este brief describe **qué construir y en qué orden**.
> Idioma: este brief está en español. Código, commits, PRs e issues van en inglés. Los mensajes del bot y su persona van en español.

---

## 1. Objetivo

Un bot para el grupo de WhatsApp de Albert y sus amigos, impulsado por un **modelo de IA local "abliterated"** (sin rechazos añadidos por alineamiento) que corre en su propio PC. Todo el texto del grupo se queda en su máquina: el modelo se consulta por `localhost`, sin APIs de terceros.

Para qué sirve (v1): humor y bromas internas, roasts entre colegas, opinar de fútbol y del fantasy, resumir lo que se ha hablado, trivia y conversación libre cuando alguien lo invoca.

Voz del bot (decisión de Albert, 2026-12-03): **castellano de España con tuteo**. Nada de voseo ni de español rioplatense, ni en el prompt de persona ni en los mensajes fijos del bot. Pedido textual: «Quiero que el bot hable sin voseo, sino en castellano de españa, nada de rioplatense por favor».

Éxito de v1: en un grupo de pruebas, `!bot <texto>` obtiene una respuesta coherente y con la personalidad definida, sin tumbar la sesión de WhatsApp, sin responder fuera de lo permitido y con un interruptor de apagado que funciona.

## 2. Alcance

**Dentro de v1**
- Conexión a WhatsApp con una librería no oficial (Baileys) usando un **número secundario**.
- Responder solo en grupos de una allowlist y solo cuando se invoca al bot (prefijo `!bot`, mención o respuesta a un mensaje del bot).
- Historial corto en memoria por grupo para dar contexto.
- Cliente de un `llama-server` local (API compatible con OpenAI).
- Límites de frecuencia, tope de longitud de salida y comandos de administración (pausa, reanudar, estado).
- Simulador por consola para probar todo sin WhatsApp.
- Evaluación comparativa de modelos (14B denso frente a 30B-A3B MoE).

**Fuera de v1** (no construir sin autorización explícita)
- Persistencia de mensajes en disco, bases de datos, memoria a largo plazo.
- Llamadas a herramientas, funciones, búsqueda web, ejecución de código o acceso a archivos desde el modelo.
- Voz, imágenes, stickers, multimodal.
- Mensajes no solicitados, difusiones, mensajes privados a miembros, cualquier chat fuera de la allowlist.
- Panel web, despliegue en la nube, multiusuario.

## 3. Decisiones ya tomadas

| Tema | Decisión |
|---|---|
| Hardware | RTX 5070 (12 GB VRAM), 32 GB RAM DDR5 |
| Servidor del modelo | `llama.cpp` (`llama-server`), API OpenAI-compatible en `http://127.0.0.1:8080` |
| Modelo inicial | Qwen3 14B abliterated, GGUF Q4_K_M (cabe entero en VRAM) |
| Modelo a comparar | Qwen3 30B-A3B abliterated con expertos volcados a RAM (`-ncmoe`) |
| Modelo descartado | `Qwen3.8-Distill-35B-A3B-Coder-Abliterated`: prueba de concepto, cuantización a 2 bits, orientado a código y con build propio de ROCmFPX |
| WhatsApp | Baileys (paquete npm `baileys`), no oficial; número secundario |
| Lenguaje | TypeScript estricto, Node 24 LTS, pnpm |
| Pruebas | Vitest + simulador propio |
| Arquitectura | Features colocadas en `src/features/<nombre>/`, puertos y adaptadores, comprobada con dependency-cruiser |
| Git | `main` -> `dev` -> ramas `feat/*`, `fix/*`, `chore/*`; los agentes hacen commit, push y abren PR hacia `dev`; **Albert hace todos los merges a mano** |

## 4. Arquitectura

```
Grupo WhatsApp
     |  (Baileys, WebSocket)
     v
[transport-whatsapp]  --normaliza-->  IncomingMessage
     |                                      |
     |                              [trigger] ¿allowlist + invocado?
     |                                      |
     |                              [conversation] historial + prompt
     |                                      |
     |                              [guardrails] límites de frecuencia
     |                                      |
     |                              [llm] POST /v1/chat/completions
     |                                      |  (localhost:8080)
     |                              [guardrails] filtro de salida
     v                                      |
 sendToChat()  <--------- único punto de salida con allowlist
```

Principios:
- El **dominio** (`trigger`, `conversation`, `guardrails`) es puro: sin Baileys, sin `fetch`, sin `fs`. Define los puertos (`Transport`, `LlmClient`, `Clock`).
- Los **adaptadores** (`transport-whatsapp`, `llm`) implementan los puertos. Hay también `FakeTransport` y `FakeLlm` para el simulador y los tests.
- `src/main.ts` es la única raíz de composición.
- Hay **un único punto de salida** hacia WhatsApp (`sendToChat`) que comprueba la allowlist. Ningún otro módulo envía mensajes.

Estructura de directorios objetivo:

```
src/
  main.ts
  config/                 (único sitio que lee process.env, validado con zod)
  features/
    _template/            (feature canónica de referencia, se crea en el hito M0)
    transport-whatsapp/
    trigger/
    conversation/
    llm/
    guardrails/
    admin/
  infra/                  (logger, reloj, utilidades)
fixtures/scenarios/       (conversaciones de ejemplo en JSON)
evals/                    (evaluación de modelos y de skills)
docs/                     (feature-map.md, runbook.md, glossary.md)
odd/                      (documentos de feature que genera ODD)
scripts/
```

## 5. Restricciones duras (las impone CI, no la buena voluntad)

1. **Allowlist de salida:** el bot solo escribe en grupos de `ALLOWED_GROUPS`. Test de contrato: ningún envío sale a un JID fuera de la lista.
2. **Solo si lo invocan:** nunca responde a mensajes no dirigidos al bot ni a mensajes propios o de otros bots (sin bucles).
3. **Sin herramientas para el modelo:** las peticiones al LLM nunca incluyen `tools` ni `functions`. Test de contrato. Es la defensa principal frente a inyección de prompts de los amigos.
4. **Privacidad:** el texto de los mensajes no se escribe en logs por encima de nivel `debug` ni se persiste en disco. Test del "canario": se inyecta una cadena única en el pipeline y se comprueba que no aparece en los logs.
5. **Secretos:** `auth/`, `.env*` y `*.gguf` están en `.gitignore`; el chequeo de higiene del repo falla si alguno está versionado.
6. **Concurrencia del modelo:** una sola petición activa al LLM, cola máxima de 3; si se llena, se descarta con respuesta corta de "ocupado".
7. **Mensajes antiguos:** al arrancar se ignora todo lo anterior al instante de conexión (no responder al histórico).
8. **Tipado estricto y sin atajos:** sin `any`, `@ts-ignore`, `console.*`, `eval`, `child_process`.

Valores por defecto (configurables): historial 20 mensajes, presupuesto de contexto 3000 tokens de 8192, `max_tokens` 300, tope de 1200 caracteres por respuesta, 3 invocaciones por minuto por usuario y 10 por minuto globales, timeout del LLM 60 s.

## 6. Feature Map inicial

El agente crea `docs/feature-map.md` en el hito M0 con estas entradas (completar selectores y rutas reales según se construya):

| Feature | Qué es (punto de vista del usuario) | Ubicación | Notas |
|---|---|---|---|
| `transport-whatsapp` | El bot aparece como un contacto más del grupo y se reconecta solo | `src/features/transport-whatsapp/` | Emparejamiento por QR o código; reconexión con backoff; los IDs de participante pueden llegar como LID |
| `trigger` | Decide si un mensaje va dirigido al bot | `src/features/trigger/` | Prefijo, mención, respuesta a mensaje del bot |
| `conversation` | Recuerda lo último que se habló y arma el prompt | `src/features/conversation/` | Buffer circular acotado en RAM |
| `llm` | Habla con el modelo local | `src/features/llm/` | Quita bloques `<think>`; un solo hilo |
| `guardrails` | Frena el spam y recorta salidas largas | `src/features/guardrails/` | Frecuencia, longitud, patrones bloqueados |
| `admin` | Pausar, reanudar y consultar el estado del bot | `src/features/admin/` | Solo para administradores configurados |
| `config` | Variables de entorno validadas | `src/config/` | Único acceso a `process.env` |

Mantenimiento: cualquier PR que añada, mueva, renombre o elimine una feature, comando o variable de entorno actualiza este mapa en el mismo PR.

## 7. Metodología: ODD aplicada a este proyecto

Se trabaja con **Organic Driven Development** de gentle-ai, ejecutado en gentle-shell. Cada petición de implementación recorre los siete pasos; el trabajo pequeño se mantiene ligero y el sustancial deja un único documento de feature recuperable entre sesiones.

| Paso ODD | Aplicación en este proyecto |
|---|---|
| 1. Authorize | Preguntas, revisiones y propuestas son solo lectura. Se modifica código solo cuando Albert pide un cambio |
| 2. Explore | Leer el código y los docs afectados; para entender algo amplio, un explorador de solo lectura |
| 3. Resolve uncertainty | Resolver las incertidumbres de la sección 7.1 **investigando**, nunca suponiendo |
| 4. Classify | Pequeño (cambio entendido, localizado) frente a sustancial (varias features, contrato nuevo, riesgo alto) |
| 5. Track | Solo si es sustancial: un documento de feature en `odd/` con tareas y estado |
| 6. Implement | Tarea a tarea, copiando el patrón de `src/features/_template/` |
| 7. Close | Cierre con prueba verificada: salida de tests, transcripción del simulador y comprobaciones estáticas en verde |

### 7.1 Incertidumbres que hay que resolver antes de asumir

1. ¿Qué sistema operativo usa el PC de Albert? Condiciona scripts, rutas y cómo se arranca `llama-server`. Detectarlo y anotarlo en `docs/runbook.md`.
2. ¿Qué versión de `llama.cpp` y qué build de CUDA funcionan con la RTX 5070 (Blackwell)? Comprobar que el binario arranca y usa la GPU.
3. API vigente de Baileys: nombre del paquete, flujo de emparejamiento, forma de los eventos `messages.upsert` y diferencia entre mensajes `notify` y de histórico.
4. Cómo llegan las menciones y las respuestas citadas en Baileys, y si los JID de participantes llegan como número o como LID.
5. Cómo desactivar el modo razonamiento de Qwen3 por petición (`/no_think` u otro mecanismo) y qué hace la plantilla de chat del GGUF elegido.
6. ¿Qué cuantización y cuántos expertos en RAM (`-ncmoe`) caben con margen en 12 GB para el 30B-A3B?
7. Latencia real: tokens por segundo y tiempo hasta el primer token con 14B y con 30B-A3B.

Cada una se cierra con una nota breve en el documento de feature correspondiente, con la evidencia (comando y salida).

### 7.2 Clasificación de los hitos

Ver sección 9: M0, M2 y M5 son sustanciales (documento de feature propio); M1, M3 y M4 también lo son por su riesgo. Los arreglos puntuales posteriores (un regex, un mensaje de error) son pequeños y no necesitan documento.

## 8. Metodología: RDD (Receipt-Driven Development)

RDD es la revisión nativa de gentle-shell: tras cada commit de una unidad de trabajo, el cambio exacto se congela, se evalúa su riesgo y se revisa con la profundidad adecuada (pasiva sin lentes, media con una lente, alta con las cuatro: **Risk, Resilience, Readability, Reliability**). Se permite como máximo una corrección acotada y un reconocimiento exacto cierra la transacción. **La entrega sigue siendo de Albert.**

Reglas:
- RDD es **opt-in y decisión de Albert**. Los agentes no lo activan ni lo desactivan. Al empezar, consultan el estado con `gentle-ai review mode status --cwd <repo>` y lo anotan en el PR (`RDD: on/off`).
- Si está activo, tras cada commit de unidad de trabajo se ejecuta la evaluación sobre el rango no revisado.
- Los elementos de **riesgo alto** exigen verificador independiente, escribiera quien escribiera el cambio.

Mapa de riesgo de este proyecto:

| Nivel | Áreas | Qué miran las lentes |
|---|---|---|
| Alto | Credenciales y sesión de WhatsApp (`auth/`), allowlist y `sendToChat`, lógica de `trigger`, autorización de `admin`, ensamblado del prompt (superficie de inyección), reconexión (riesgo de bucle y baneo), `.gitignore` y secretos | Risk: datos, credenciales y permisos. Resilience: fallos, reintentos y concurrencia |
| Medio | Cliente `llm`, `conversation` (tamaño del buffer), `guardrails` | Una lente enfocada según el cambio |
| Pasivo | Documentación, tests, refactors sin cambio de comportamiento | Lectura estructural |

Las cuatro lentes aplicadas aquí: **Risk** (datos, credenciales, permisos, contratos), **Resilience** (fallos, reintentos, concurrencia), **Readability** (API, mensajes, documentación), **Reliability** (la lógica que los tests deben fijar).

## 9. Flujo Git

```
main  <-- Albert, a mano
  ^
 dev  <-- Albert, a mano (merge de los PR)
  ^
feat/<slug>  fix/<slug>  chore/<slug>   <-- agentes
```

- Los agentes ramifican **desde `dev`**, hacen commits atómicos con Conventional Commits (`feat(trigger): ...`), hacen push y abren un PR hacia `dev`.
- Los agentes **no hacen merge** de nada y nunca hacen push a `main` ni a `dev`.
- Un PR por unidad coherente; debe poder entenderse y revertirse de forma aislada.
- Cada PR incluye: qué y por qué (con enlace al issue), cómo se verificó (comandos y salida), si se actualizó el Feature Map, nueva restricción propuesta (si aplica) y estado de RDD.

## 10. Plan por hitos

Cada hito es una unidad ODD con su documento de feature. Los criterios de aceptación son comprobables; si el agente no puede comprobar uno, lo dice explícitamente.

### M0: Andamiaje y restricciones
- Repo con pnpm, TypeScript estricto, ESLint, Vitest, dependency-cruiser, `.gitignore` con `auth/`, `.env*`, `*.gguf`, `logs/`.
- Scripts: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm arch`, `pnpm check` (todo junto más higiene del repo).
- `src/features/_template/` como feature canónica, `docs/feature-map.md`, `docs/runbook.md`, `docs/glossary.md`.
- **Aceptación:** `pnpm check` en verde en una rama limpia; una importación prohibida de prueba hace fallar `pnpm arch`.

### M1: Cliente LLM y simulador de extremo a extremo
- Cliente `llm` contra `llama-server` con timeout, cola y limpieza de `<think>`.
- `FakeTransport` y `pnpm sim` (escenarios JSON y modo interactivo).
- Servidor LLM simulado para tests sin GPU.
- **Aceptación:** con el modelo real, `pnpm sim` produce una respuesta coherente a un escenario; con el simulado, los tests pasan sin red. Se resuelven las incertidumbres 2, 5 y 7.

### M2: Trigger, conversación y guardrails
- Reglas de invocación, buffer circular, ensamblado de prompt con presupuesto de tokens, límites de frecuencia, filtro de salida.
- **Aceptación:** escenarios del simulador cubren: mensaje sin invocar (sin respuesta), invocación válida, spam (limitado), mensaje propio (ignorado), grupo fuera de la allowlist (ignorado), intento de inyección (el modelo no recibe herramientas). Test del canario de privacidad en verde.

### M3: Transporte WhatsApp (Baileys)
- Emparejamiento, persistencia de sesión en `auth/`, reconexión con backoff, normalización de mensajes, indicador "escribiendo", ignorar histórico al arrancar.
- **Aceptación automática:** tests del adaptador con eventos grabados. **Aceptación manual (solo Albert):** emparejar el número secundario y comprobar en un grupo de pruebas que `!bot hola` responde. El agente deja una lista de pasos y declara qué no pudo verificar.
- Se resuelven las incertidumbres 3 y 4. **Riesgo alto en RDD.**

### M4: Administración y robustez
- Comandos `!bot pausa`, `!bot reanuda`, `!bot estado` solo para administradores configurados.
- Manejo de caída de `llama-server`, de desconexión y de cierre ordenado.
- **Aceptación:** tests de autorización; con el LLM caído el bot responde un aviso breve y no se queda en bucle. **Riesgo alto en RDD.**

### M5: Evaluación de modelos y persona
- Script de evaluación en `evals/`: prompts fijos, tokens por segundo, latencia p50 y p95, comparación 14B frente a 30B-A3B.
- Ajuste de la persona (system prompt en español) con una rúbrica de calidad.
- **Aceptación:** informe en `evals/` con cifras reales; objetivo de partida: respuesta visible en menos de 20 s en p95 con `max_tokens` 300 (a confirmar con la medición, no se da por garantizado). Se resuelve la incertidumbre 6.

## 11. Estrategia de verificación (tres niveles)

1. **Nivel 1, sin GPU ni WhatsApp:** tests unitarios y de integración con `FakeLlm` y `FakeTransport`. Lo ejecuta el agente siempre.
2. **Nivel 2, modelo real sin WhatsApp:** `pnpm sim` y `pnpm bench:llm` contra `llama-server`. Lo ejecuta el agente si Albert ha dejado la ruta del modelo (`LLM_MODEL_PATH`); el agente **nunca descarga pesos** por su cuenta.
3. **Nivel 3, WhatsApp real:** solo en un grupo de pruebas con el número secundario. El agente puede ejecutar `pnpm dev:wa` únicamente si `auth/` existe y `ALLOWED_GROUPS` contiene solo el grupo de pruebas; en otro caso declara el límite y entrega la lista de pasos manuales. **Jamás se prueba en el grupo real de amigos.**

## 12. Riesgos

| Riesgo | Mitigación |
|---|---|
| Baileys viola los términos de WhatsApp y el número puede ser baneado de forma permanente | Número secundario, solo responder cuando se invoca, volumen bajo, sin mensajes no solicitados, reconexión con backoff |
| Modelo sin rechazos: puede decir cosas inadecuadas en el grupo | Persona con límites propios, sin herramientas, filtro de salida, interruptor de pausa, aviso al grupo |
| Inyección de prompts por parte de los amigos | Sin herramientas ni acceso a archivos, prompt con delimitadores claros, salida acotada |
| Privacidad: el bot lee todo lo que se escribe en el grupo | Todo local, historial solo en RAM, sin logs de contenido, **avisar al grupo** de que existe el bot y qué guarda |
| Calidad degradada por la abliteración | Evaluación en M5 y posibilidad de cambiar de modelo sin tocar el código (variable `LLM_BASE_URL` y nombre del modelo) |
| 12 GB de VRAM justos con el 30B-A3B | Empezar por el 14B; ajustar `-ncmoe` y el contexto con mediciones |
| Cambios en la API de Baileys | Aislar el adaptador detrás del puerto `Transport` y fijar versión |

## 13. Definición de hecho para v1

- [ ] M0 a M5 cerrados con prueba verificada en cada PR.
- [ ] `pnpm check` en verde en `dev`.
- [ ] Todas las restricciones duras de la sección 5 cubiertas por tests o comprobaciones automáticas.
- [ ] `docs/feature-map.md` y `docs/runbook.md` al día.
- [ ] Prueba manual en el grupo de pruebas realizada por Albert (M3 y M4), con constancia en el PR.
- [ ] Informe de evaluación de modelos en `evals/`.

## 14. Prompt de arranque para el agente

Pegar en gentle-shell tras crear el repo con `main` y `dev`, y con `AGENTS.md` y este `BRIEF.md` en la raíz:

```
Lee AGENTS.md y BRIEF.md completos. Trabaja con ODD y respeta el flujo Git
(ramas desde dev, PR hacia dev, sin merges).

1. Consulta el estado de RDD con `gentle-ai review mode status --cwd .` y
   dímelo; no lo actives tú.
2. Detecta mi sistema operativo y anota en docs/runbook.md lo que necesites
   saber para los scripts (incertidumbre 1 del brief).
3. Empieza por el hito M0 (andamiaje y restricciones). Es una tarea
   sustancial: crea su documento de feature en odd/ y avanza tarea a tarea.
4. Al cerrar M0, abre el PR hacia dev con la evidencia de `pnpm check` y
   párate: no empieces M1 hasta que yo haya hecho el merge.
```
