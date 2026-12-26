# Reglas de Ingeniería y Desarrollo (AI Rules)

Estas reglas son de cumplimiento obligatorio para cualquier código generado, modificado o refactorizado en este repositorio.

## 1. Principios Generales
- **Cambios atómicos:** Resuelve una tarea a la vez. No refactorices archivos no relacionados sin pedir confirmación.
- **Cero suposiciones:** Si faltan requisitos, tipos de datos o contexto de arquitectura, pregunta antes de escribir código.
- **No romper lo que funciona:** Antes de modificar una función existente, verifica dónde se importa y qué contratos de datos depende de ella.

## 2. Arquitectura y Código Limpio
- **Separación de responsabilidades:** Mantén separada la interfaz (`ui/` o `components/`), la lógica de negocio (`services/`), el acceso a datos (`db/` o `repositories/`), utilidades (`utils/`) y tipos (`types/`).
- **Funciones cortas:** Máximo 30-40 líneas por función. Si supera ese límite, divídela en subfunciones con nombres descriptivos.
- **Tipado estricto:** Prohibido usar `any` (TypeScript) o funciones sin type hints (Python). Define interfaces o esquemas explícitos para entradas y salidas.
- **Nomenclatura:** Nombres claros y autoexplicativos en un solo idioma consistente en todo el proyecto. Evita abreviaturas crípticas (`usr`, `tmp`, `d`).
- **Limpieza:** Elimina imports sin usar, variables muertas y `console.log` / `print` de depuración antes de dar por terminada una tarea.

## 3. Seguridad (Prioridad Máxima)
- **Secretos:** Jamás escribas API keys, tokens, contraseñas o credenciales en el código fuente. Usa siempre variables de entorno (`.env`) y documenta el nombre de la variable en `.env.example`.
- **Validación en servidor:** Toda entrada de usuario, parámetro de URL o payload de API debe validarse en el backend usando esquemas estrictos (ej. Zod en JS/TS o Pydantic en Python).
- **Base de datos:** Usa exclusivamente consultas parametrizadas o ORM. Nunca concatenes strings en consultas SQL. Verifica que las políticas RLS (Row Level Security) o permisos de acceso estén activos.
- **Manejo de errores:** Captura errores de forma controlada. Nunca expongas stack traces, rutas internas ni mensajes crudos de base de datos al usuario final.

## 4. Comentarios y Documentación
- **Comentarios por función:** Toda función pública o de lógica de negocio debe incluir un bloque JSDoc (JS/TS) o Docstring estilo Google (Python) especificando:
  - Propósito breve (el *porqué*, no el *cómo* obvio).
  - Parámetros y tipos.
  - Valor de retorno.
  - Errores o excepciones que puede lanzar.
- **README vivo:** Si se agrega una nueva dependencia crítica, variable de entorno, comando o cambio de arquitectura, propone la actualización correspondiente en `README.md`.

## 5. Testing y QA Seguro
- **Entorno aislado:** Los tests nunca deben apuntar a bases de datos o servicios de producción. Usa mocks, SQLite en memoria o entornos locales/staging.
- **Cobertura mínima:** Toda lógica de negocio nueva requiere tests unitarios (Vitest/Pytest). Todo flujo crítico de usuario requiere test E2E (Playwright).
- **Casos borde (Edge Cases):** Incluye pruebas para entradas vacías, valores nulos, tipos incorrectos, límites numéricos y fallos de red.
- **Integridad:** Nunca elimines, comentes ni debilites un test existente para forzar que pase. Corrige el código, no la prueba.

## 6. Registro de Errores
- Cuando se resuelva un bug no trivial, genera una entrada lista para copiar en `BUGS_LOG.md` indicando causa raíz, solución y el test de regresión asociado.
