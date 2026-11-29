# Bienes Raíces México

Una plataforma moderna de bienes raíces para el mercado mexicano, inspirada en Zillow.

## Estado del Proyecto

La aplicación permite buscar y publicar propiedades, guardar búsquedas y enviar mensajes.
Next.js atiende las peticiones y Supabase gestiona las sesiones, los datos y las fotos.
El borrador del anuncio se guarda en el navegador hasta completar la publicación.

**👉 Ver [ROADMAP.md](./ROADMAP.md) para el plan completo de implementación.**

## Tecnologías

### Frontend
- **Next.js 16** - Framework React con App Router
- **TypeScript** - Tipado estático
- **Tailwind CSS** - Estilizado
- **shadcn/ui** - Componentes UI
- **Lucide React** - Iconos
- **React Hook Form** - Manejo de formularios
- **Zod** - Validación de esquemas
- **TanStack Query** - Gestión de estado del servidor
- **Embla Carousel** - Carruseles de imágenes

### Backend
- **Next.js API Routes** - API endpoints
- **Supabase Auth** para las sesiones de usuario
- **PostgreSQL y PostgREST** para las consultas, los permisos y la publicación de anuncios
- **Supabase Storage** para imágenes

### Mapas y Geolocalización
- **Mapbox GL JS** - Mapas interactivos (pendiente de configurar)

## Estructura del Proyecto

```
realestate-mexico/
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── layout.tsx       # Layout principal
│   │   ├── page.tsx         # Homepage
│   │   └── globals.css      # Estilos globales
│   ├── components/
│   │   ├── ui/              # Componentes shadcn/ui
│   │   └── layout/          # Navbar, Footer
│   ├── lib/
│   │   ├── supabase/        # Clientes para navegador y servidor
│   │   └── utils.ts         # Utilidades
│   ├── constants/           # Estados mexicanos, tipos de propiedad
│   ├── hooks/               # React hooks personalizados
│   └── types/               # Tipos TypeScript
├── supabase/
│   └── migrations/          # Esquema, funciones y permisos de PostgreSQL
└── public/                  # Archivos estáticos
```

## Base de Datos

### Modelos Principales:

- **User** - Usuarios (USER, AGENT, ADMIN roles)
- **Property** - Propiedades con datos mexicanos (colonia, municipio, estado)
- **PropertyImage** - Imágenes de propiedades
- **Favorite** - Favoritos de usuarios
- **SavedSearch** - Búsquedas guardadas
- **Inquiry** - Consultas/contactos

### Tipos de Propiedad:
- CASA (Casa)
- DEPARTAMENTO (Departamento)
- TERRENO (Terreno)
- LOCAL_COMERCIAL (Local Comercial)
- OFICINA (Oficina)
- BODEGA (Bodega)
- RANCHO (Rancho)

## Configuración

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar Supabase

Copia `.env.example` a `.env.local` y configura la URL y la clave pública de Supabase.
Las migraciones SQL de `supabase/migrations` definen el esquema y los permisos.
En una base Supabase nueva, aplica los archivos por orden de fecha con el gestor de migraciones.
En una instalación existente, compara primero el esquema con la migración inicial
`20261128000000`. Si coincide, registra esa versión como aplicada y ejecuta únicamente
las migraciones posteriores. Con la CLI vinculada al proyecto correcto se usa
`supabase migration repair 20261128000000 --status applied` y después `supabase db push`.
Revisa las cuentas ADMIN existentes antes de habilitar el acceso. Las migraciones conservan sus roles.

La versión anterior guardaba las acciones «pausar» y «eliminar» en el mismo campo.
Los anuncios inactivos anteriores siguen ocultos del catálogo y se muestran al propietario como pausados.
Las eliminaciones nuevas se distinguen por `deletedAt`.

### 3. Iniciar servidor de desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## Variables de Entorno

Copia `.env.example` a `.env` y configura:

- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Conexión a la API de Supabase
- `NEXT_PUBLIC_MAPBOX_TOKEN` - Token de Mapbox (obtén en https://mapbox.com)
- `UPLOADTHING_SECRET` - Secret de UploadThing para subida de imágenes

## Scripts Disponibles

```bash
npm run dev      # Iniciar servidor de desarrollo
npm run build    # Construir para producción
npm run start    # Iniciar servidor de producción
npm run lint     # Ejecutar linter
```

## 🗺️ Roadmap y Planificación

Este proyecto sigue un roadmap estratégico de 5 fases para transformar la plataforma de un prototipo a una aplicación de producción completa.

### Documentos del Roadmap

- **[ROADMAP.md](./ROADMAP.md)** - Roadmap completo y detallado (16 semanas)
- **[ROADMAP_QUICK_REFERENCE.md](./ROADMAP_QUICK_REFERENCE.md)** - Referencia rápida del roadmap
- **[PHASE1_IMPLEMENTATION.md](./PHASE1_IMPLEMENTATION.md)** - Guía detallada de implementación para Fase 1
- **[TASKS_BREAKDOWN.json](./TASKS_BREAKDOWN.json)** - Desglose de tareas para herramientas de gestión de proyectos

### Fases del Roadmap

1. **Fase 1: Foundation & Security** (3 semanas) - 🔴 CRÍTICA
   - Integración de base de datos
   - API completa
   - Autenticación completa
   - Gestión de imágenes en la nube

2. **Fase 2: Core Features** (3 semanas) - 🔴 CRÍTICA
   - Páginas de detalle de propiedades
   - Búsqueda y filtros
   - Favoritos y búsquedas guardadas
   - Panel de administración

3. **Fase 3: Enhancement & Optimization** (3 semanas) - 🟡 IMPORTANTE
   - Optimización de rendimiento
   - Testing y QA
   - SEO y Analytics

4. **Fase 4: Intelligence & Innovation** (3 semanas) - 🟢 INNOVACIÓN
   - Features de IA
   - Inteligencia de mercado
   - Herramientas avanzadas

5. **Fase 5: Monetization & Scale** (4 semanas) - 🟢 REVENUE
   - Listings premium
   - Sistema de suscripciones
   - Escalabilidad

**Ver [ROADMAP.md](./ROADMAP.md) para detalles completos.**

## Próximos Pasos Inmediatos

**⚠️ Estado Actual:** La aplicación usa datos de prueba (mock data). La **Fase 1** es crítica para hacer la plataforma funcional.

1. **Revisar** el roadmap completo en `ROADMAP.md`
2. **Comenzar** con Fase 1, Semana 1 (ver `PHASE1_IMPLEMENTATION.md`)
3. **Configurar** variables de entorno (ver `.env.example`)
4. **Implementar** API routes para propiedades
5. **Reemplazar** todos los datos de prueba con consultas a la base de datos

## Características Mexicanas

- ✅ Idioma español en toda la interfaz
- ✅ Formato de moneda en pesos mexicanos (MXN)
- ✅ Formato de direcciones mexicanas (calle, colonia, municipio, estado, CP)
- ✅ 32 estados mexicanos soportados
- ✅ Terminología de bienes raíces local

## Licencia

MIT


## Prueba de comprador y vendedor

Cada pull request inicia Supabase en un entorno desechable, aplica las migraciones,
compila la aplicación y ejecuta la prueba de navegador. La prueba crea dos cuentas
locales, publica un borrador, busca el anuncio, envía un mensaje y comprueba el
acceso al contacto y los cambios de disponibilidad.

Para reproducirla con Docker, la CLI de Supabase y Node.js 24, ejecuta
`supabase start` en este repositorio. Usa la URL de la API y la clave pública
locales en `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en tu shell.
Con esas variables configuradas, ejecuta:

```bash
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```
## Supabase Storage maintenance

The daily GitHub Actions workflow reports measured bytes and object counts for every bucket, including objects without size metadata. The default warning threshold is 750,000,000 bytes. Each cleanup run handles up to 200 unreferenced Urbanify WebP uploads that have been untouched for at least seven days. It preserves images linked from a listing, gallery or profile, including inactive and soft-deleted listings. Other buckets and legacy filenames are outside automatic cleanup.

After applying the storage-maintenance migration, configure a GitHub environment named `storage-maintenance` restricted to the default branch. Set `SUPABASE_URL` as an environment variable and `SUPABASE_STORAGE_MAINTENANCE_KEY` as an environment secret using a dedicated Supabase server-side secret for the same project. Optionally set `STORAGE_WARNING_BYTES` in that environment. Run **Supabase storage maintenance** with **Report eligible uploads without deleting them** checked, review the summary, then set the environment variable `STORAGE_CLEANUP_ENABLED` to `true` to enable daily deletion. Until then, scheduled runs report usage and eligible uploads.

The worker deletes file bytes through Supabase Storage, and retries failed deletions on later runs. A superseded browser draft can reference an upload that has expired. Re-select that photo before publishing again. The report measures Storage metadata and should be compared with Supabase billing and quota reports for project-level capacity planning.
