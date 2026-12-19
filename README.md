# Proyecto Tours v2 — Cusco + Puno, 4 idiomas

Sitio web de agencia de viajes que fusiona lo mejor de dos referentes del sur andino
(catálogo por destinos, confianza, FAQ y contacto directo de un operador de Puno; mega-menú,
"Personaliza tu viaje" e "Info útil" de un operador de Cusco), con panel administrador
y contenido en **Español, Inglés, Portugués y Chino mandarín**.

## Qué se tomó de cada referencia

| Elemento | Origen | Implementación |
|---|---|---|
| Navegación por destinos (Puno/Titicaca, Cusco, Arequipa, Bolivia) | Puno | Entidad **Destinos** + mega-menú con imagen y conteo |
| Tipos de experiencia (tradicional, privado, vivencial, aventura, paquetes) | Puno | Entidad **Tipos**, filtro en el listado |
| Tarjeta con calificación, reseñas, % de descuento y duración en horas | Puno | Campos `rating`, `reviewsCount`, `discountPercent`, `durationHours` |
| Formulario con adultos / niños y precio de niño | Puno | Cotizador con total estimado en el detalle |
| Cifras de confianza, "¿Por qué elegirnos?" (6), FAQ, razón social y RUC | Puno | Editable en Configuración / Preguntas frecuentes |
| Hero con video opcional y buscador | Cusco | Imagen o `.mp4` + buscador con destino |
| "Personaliza tu viaje" en 3 pasos | Cusco | Bloque editable |
| Guías de destino ("Conoce Perú") | Cusco | Página `/destino/:slug` con descripción, destacados y tours |
| "Info útil" (clima, boletos, transporte) | Cusco | Entidad **Páginas** con menú propio |
| Certificaciones / aliados | Ambos | Lista de logos editable |
| **Mejoras propias** | — | URLs por idioma (`/es`, `/en`, `/pt`, `/zh`), respaldo automático al español, indicador de traducciones pendientes, colores de marca configurables, calificación por tour (no la misma en todos), barra de reserva fija en móvil |

| Capa | Tecnología | Carpeta |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript, responsive, ES/EN/PT/ZH | `frontend/` |
| Backend | AdonisJS 6 (API REST, Lucid ORM, tokens de acceso) | `backend/` |
| Base de datos | PostgreSQL | — |
| Imágenes | Railway Bucket (S3) en producción, carpeta `storage/` en local | — |

## Prioridad de Cusco (destino principal)

El destino que está **primero en Admin → Destinos** (campo *Orden*) se trata como destino principal. Hoy es **Cusco y Machu Picchu**:

- Aparece como acceso directo resaltado en el menú, antes de "Destinos".
- La portada abre con "Lo mejor de Cusco y Machu Picchu" (sus destacados primero, hasta 6) y luego "Extiende tu viaje: Titicaca y más" con los otros destinos.
- Todos los listados (tours, relacionados, panel) ordenan primero por el orden del destino y luego por el orden del tour.
- Portada, eslogan, preguntas frecuentes (Machu Picchu, Camino Inca, boleto turístico) y páginas "Info útil" están enfocados en Cusco.
- Datos de ejemplo: 11 tours de Cusco (Machu Picchu 1 y 2 días, Camino Inca 4D y 2D, Salkantay, Humantay, City tour, Valle Sagrado, Maras y Moray, Montaña de 7 Colores, paquete 6D), 5 de Puno y 1 de Arequipa.

Para priorizar otro destino en el futuro basta con cambiar el orden en el panel; no hay que tocar código.

## Qué puede hacer el administrador (`/admin`)

- **Tours y precios**: precio adulto, oferta y niño editables directamente en la tabla; publicar/ocultar, destacar en portada; indicador de idiomas sin traducir.
- **Formulario de tour** (pestañas ES / EN / PT / 中文, con el texto en español como referencia bajo cada campo y botón "copiar del español" para listas e itinerario): título, resumen, descripción, lo más destacado, itinerario por días, incluye / no incluye, qué llevar, FAQ propias del tour, destino, tipo, días/noches/horas, dificultad, compartido/privado, calificación y n.º de reseñas, imagen principal y galería.
- **Destinos** y **Tipos de experiencia**: nombre, textos, imagen, orden, visibilidad, "mostrar en portada".
- **Preguntas frecuentes** y **Páginas "Info útil"**: contenido en 4 idiomas; cada página tiene grupo del mega-menú, subtítulo opcional (p. ej. "Enero - Febrero") y marca "Lo más destacado" (con imagen).
- **Configuración del sitio**: identidad, logo, ícono de pestaña y colores · idiomas · portada (imagen, video, títulos) · cifras y TripAdvisor · contacto y mapa · redes sociales (4 principales + otras con ícono propio) · "¿Por qué elegirnos?" (pregunta de confianza + íconos propios o predefinidos) · "Pasajeros felices" (publicaciones de redes, premio y botón a "¿Por qué elegirnos?") · videos cortos (máx. 20, carrusel de 4) · testimonios · certificaciones con PDF (vista previa en el sitio) · grupos del menú "Info útil" · asistente virtual.
- **Reseñas**: los visitantes inician sesión con Google y publican al instante (nombre, foto, estrellas, fecha y hora); el administrador puede corregir, ocultar o eliminar.
- **Consultas**: bandeja con adultos/niños, idioma del visitante y estado.
- **Mi cuenta**: cambio de contraseña.

### Cómo funciona el multilenguaje

- Cada texto visible se guarda en PostgreSQL como JSONB: `{"es": "...", "en": "...", "pt": "...", "zh": "..."}`.
- Si falta una traducción, el sitio muestra el texto en español (nunca un hueco).
- Los textos fijos de la interfaz (botones, menús) están en `frontend/src/i18n.tsx`.
- La URL lleva el idioma (`/pt/tour/...`), así cada versión se puede compartir e indexar por separado.
- El chino carga fuentes Noto Sans/Serif SC solo cuando se elige 中文.

Las imágenes subidas se optimizan automáticamente (WebP, máx. 1920 px) y se sirven desde `GET /media/*` del backend, por lo que el bucket puede ser privado.

## Ejecutar en local

Requisitos: Node 22+ y PostgreSQL.

```bash
# 1) Base de datos
createdb tours

# 2) Backend
cd backend
cp .env.example .env          # ajusta DB_USER / DB_PASSWORD
node ace generate:key         # rellena APP_KEY
npm install
node ace migration:run
node ace db:seed              # crea el admin y datos de ejemplo
npm run dev                   # http://localhost:3333

# 3) Frontend (otra terminal)
cd frontend
cp .env.example .env          # VITE_API_URL=http://localhost:3333
npm install
npm run dev                   # http://localhost:5173  -> panel en /admin
```

Usuario inicial: el definido en `ADMIN_EMAIL` / `ADMIN_PASSWORD` del `.env` del backend. Cámbialo desde "Mi cuenta" después del primer ingreso.

## Despliegue en Railway

Un proyecto con 4 piezas: **Postgres**, **Bucket**, **backend** y **frontend**. Sube este repositorio a GitHub y crea cada servicio desde el repo indicando su *Root Directory*.

1. **Postgres**: *New → Database → PostgreSQL*.
2. **Bucket**: *New → Bucket*. Anota su nombre de servicio (p. ej. `Bucket`).
3. **backend**: *New → GitHub Repo*, Root Directory = `/backend`. Configuración del servicio (Settings): Build `npm run build` · Start `node build/bin/server.js` · Pre-deploy `npm run release` (migraciones + seed) · Healthcheck `/health` · Watch paths `/backend/**`. Railway ya no recomienda `railway.json`, por eso esta configuración va en el servicio. Variables:

   ```
   NODE_ENV=production
   HOST=0.0.0.0
   LOG_LEVEL=info
   TZ=UTC
   APP_KEY=<node ace generate:key --show>
   APP_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
   CORS_ORIGIN=https://<dominio-del-frontend>
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   DRIVE_DISK=s3
   BUCKET=${{Bucket.BUCKET}}
   ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
   SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
   REGION=${{Bucket.REGION}}
   ENDPOINT=${{Bucket.ENDPOINT}}
   ADMIN_EMAIL=tu-correo@dominio.com
   ADMIN_PASSWORD=<clave-segura>
   SEED_DEMO=true          # false si no quieres tours de ejemplo
   ```
   Genera un dominio público en *Settings → Networking*.
   Si el bucket es antiguo y pide URLs estilo *path*, agrega `S3_FORCE_PATH_STYLE=true`.

4. **frontend**: *New → GitHub Repo*, Root Directory = `/frontend`. Build `npm run build` · Start `npm start` · Watch paths `/frontend/**`. Variable:

   ```
   VITE_API_URL=https://<dominio-del-backend>
   ```
   Se usa en el build, así que si cambia hay que redesplegar. Genera su dominio público y ponlo en `CORS_ORIGIN` del backend.

El seeder es idempotente: en cada deploy solo crea el admin si no existe y los datos de ejemplo si no hay tours.

## Bot de WhatsApp (WhatsApp Cloud API de Meta)

El backend expone `GET/POST /webhooks/whatsapp`. El bot repite la lógica del asistente web: menú con lista,
tours por destino o populares, detalle con enlace, preguntas frecuentes, búsqueda por texto,
cotización paso a paso (se guarda en **Consultas** como `[WhatsApp]`) y paso a asesor
(el bot calla 24 h en ese chat; el cliente vuelve al bot escribiendo *menú*). Idiomas: ES/EN/PT/中文.

Variables del servicio `backend`: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`,
`WHATSAPP_APP_SECRET`, `WHATSAPP_API_VERSION` (por defecto `v23.0`) y `SITE_URL` (URL del frontend).
Sin `WHATSAPP_TOKEN` el bot queda apagado.

Alta en Meta: developers.facebook.com → Crear app (tipo Empresa) → agregar producto WhatsApp →
copiar *Phone number ID* y generar token permanente (usuario de sistema en Business Settings) →
Webhook: URL `https://<backend>/webhooks/whatsapp`, token de verificación = `WHATSAPP_VERIFY_TOKEN`,
suscribir el campo `messages`.

## Traducción automática en el panel (DeepL / MyMemory)

Cada campo traducible del panel (textos, listas, itinerario y texto alternativo de la galería) tiene botones de traducción:

- En la pestaña **Español**: `ES → EN`, `ES → PT`, `ES → 中文`.
- En las demás pestañas: traer del español (`ES → EN`) y **retorno** (`EN → ES`), igual para PT y 中文.

El resultado es un **borrador**: se escribe en el campo, pero no se guarda hasta presionar "Guardar". Si el campo de destino ya tiene texto, pide confirmación antes de reemplazarlo. Los saltos de línea y párrafos se conservan.

El panel llama a `POST /api/admin/translate` (`{ texts, source, target }`, requiere sesión de administrador); las claves nunca llegan al navegador. Variables del servicio `backend`:

| Variable | Efecto |
|---|---|
| `DEEPL_API_KEY` | Usa DeepL (plan Free: 500 000 caracteres/mes; las claves Free terminan en `:fx`). Si DeepL falla o se agota, se usa MyMemory y el aviso lo indica. |
| `MYMEMORY_EMAIL` | Opcional. Sin DeepL se usa MyMemory: 5 000 caracteres/día anónimo, 50 000 con un correo. |

Sin ninguna variable funciona con MyMemory anónimo, que alcanza para probar pero no para traducir el catálogo (un tour completo a 3 idiomas consume varios miles de caracteres). Pruebas: `node ace test unit`.

## Reseñas con Google (inicio de sesión)

1. console.cloud.google.com → crea un proyecto → *APIs y servicios* → *Pantalla de consentimiento de OAuth* (tipo Externo, nombre de la agencia, correo de soporte) → publicar.
2. *Credenciales* → *Crear credenciales* → *ID de cliente de OAuth* → tipo **Aplicación web** →
   *Orígenes autorizados de JavaScript*: la URL del frontend (p. ej. `https://frontend-production-4fed.up.railway.app` y tu dominio propio).
3. Copia el **ID de cliente** (`….apps.googleusercontent.com`) en la variable `GOOGLE_CLIENT_ID` del servicio `backend` y vuelve a desplegar.

El ID de cliente es público por diseño (no es una clave secreta). Sin esa variable, el botón "Escribe tu reseña" no aparece.
El servidor valida cada token con Google y comprueba que fue emitido para este ID; limita a una reseña por cuenta cada 24 h.

## SEO (que Google encuentre el sitio)

- Cada página genera su título, descripción, imagen para compartir (Open Graph), URL canónica y versiones por idioma (`hreflang`). La portada usa el título y la descripción de **Configuración → SEO y Google**.
- Datos estructurados (JSON-LD): `TravelAgency` en la portada y `TouristTrip` con precio en cada tour.
- `GET /sitemap.xml` (backend) lista portada, tours, destinos y páginas en todos los idiomas activos, con URLs del frontend (`SITE_URL`). El `robots.txt` del frontend lo enlaza (se genera en el build con `VITE_API_URL`).
- Verificación de Google Search Console: variable `VITE_GOOGLE_SITE_VERIFICATION` del servicio frontend (solo el código del `content`), luego redesplegar.
- Google Analytics 4 opcional: ID `G-…` en Configuración → SEO y Google.
- Las páginas 404 llevan `noindex`.
- Limitación: el sitio es una SPA; Google ejecuta JavaScript y lo indexa, pero más lento que un sitio con HTML renderizado en el servidor. Si el tráfico orgánico es prioridad, el siguiente paso es prerender/SSR.

## API (resumen)

Pública: `GET /api/settings`, `GET /api/navigation` (destinos, tipos, páginas), `GET /api/destinations/:slug`, `GET /api/tours?destination=&category=&duration=day|multi&sort=price_asc|price_desc|duration&featured=1&q=`, `GET /api/tours/:slug` (incluye relacionados), `GET /api/faqs`, `GET /api/pages/:slug`, `POST /api/inquiries`, `GET|POST /api/reviews`, `POST /api/auth/login`, `GET /media/*`.

Admin (Bearer token): `/api/admin/tours` (CRUD) + `PATCH /api/admin/tours/:id/quick` (precios/estado), CRUD de `/api/admin/destinations`, `/api/admin/categories`, `/api/admin/pages`, `/api/admin/faqs`, `POST /api/admin/uploads`, `POST /api/admin/translate`, `GET|PUT /api/admin/settings`, `/api/admin/inquiries`, `GET /api/admin/reviews` + `PATCH|DELETE /api/admin/reviews/:id`, `PUT /api/admin/auth/password`.

Búsqueda (`q`): cada palabra debe aparecer al inicio de una palabra del título, resumen, ubicación, destino o tipo, sin importar tildes ni mayúsculas; los que coinciden en el título salen primero.

## Pendientes sugeridos

- **Traducción profesional**: los textos de ejemplo en portugués y chino son de referencia; antes de publicar, que los revise un nativo (el chino, sobre todo, en nombres de lugares).

- Pagos en línea (Niubiz / Izipay / Culqi) y reservas con fecha.
- Aviso por correo o WhatsApp cuando llega una consulta.
- SEO: el frontend es una SPA; para posicionar tours en Google conviene prerender o SSR.
- Limpieza de imágenes subidas pero no guardadas en ningún tour.
