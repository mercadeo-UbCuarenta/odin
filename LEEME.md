# Odín

Aplicación interna del área en UB Cuarenta. Etapa 1: pedidos, casos, reseñas y reportes para Servicio al Cliente.
**Hoy trabaja con datos ficticios.** Aún no está conectada a Shopify, envia.com, NotChatbot ni al correo.

## Cómo funciona
- `index.html`, `app.css`, `app.js`: pantallas, sin paso de compilación.
- `api/equipo.js`: única puerta a los datos. Valida la sesión, el rol y cada campo.
- `api/_lib/reglas.js`: festivos, plazos, límites legales y cálculo de los reportes.
- `api/_lib/db.js`: Supabase en producción; un archivo local con datos ficticios en desarrollo.
- El navegador nunca consulta la base. RLS está activo y sin políticas.

| Rol | Puede |
|---|---|
| Administrador | Todo, más usuarios y plazos |
| Servicio al Cliente | Pedidos, casos, reseñas y reportes |
| Solo consulta | Reportes |

- La sesión dura 12 horas. Cambiar la contraseña o el acceso cierra las sesiones abiertas de esa persona.
- Cinco intentos de ingreso en 15 minutos bloquean el correo hasta que pase ese tiempo.
- Un caso, chat o reseña no se puede cerrar sin tienda. Sirven también "Tienda en línea" y "No aplica".
- Si dos personas cambian el mismo caso, la segunda recibe un aviso y no pisa el cambio.

## Reportes
- **Respuesta típica:** mediana de minutos entre la llegada y la primera respuesta, solo en horario de atención (lunes a viernes de 9 a. m. a 6 p. m., sábados de 9 a. m. a 12 m., sin festivos). Si cambia el horario, se ajusta `HORARIO` en `reglas.js`.
- **Resueltos:** casos recibidos en el periodo que ya están cerrados.
- **Retrasados:** pedidos abiertos con el plazo vencido hoy.

## Desarrollo
1. Crear `.env.local` con `SESSION_SECRET` (32 caracteres o más) y `LOCAL_CLAVE`.
2. `npm run dev` y abrir http://localhost:5600. Usuarios: `sebastian@demo.local`, `ericka@demo.local`, `consulta@demo.local`.
3. `npm test`.

## Instalación
1. **Supabase:** crear un proyecto nuevo, separado de La Liga UB. En el SQL Editor, ejecutar `supabase/migrations/001_base.sql`.
2. **Administrador:** en Authentication > Users, crear el usuario con una contraseña temporal. Luego ejecutar `002_primer_administrador.sql`.
3. **Registro cerrado:** en Authentication, desactivar el registro de usuarios nuevos. Los usuarios se crean desde Administración.
4. **Datos de prueba:** `node scripts/semilla.js > datos-demo.sql` y ejecutar el resultado. Solo en un proyecto de prueba.
5. **Vercel:** importar el repositorio y cargar `SESSION_SECRET`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.

## Antes de usar datos reales
- Planes de pago de Vercel y Supabase, aprobados por Sebastian.
- Proyecto limpio de Supabase, sin datos ficticios, y la lista real de tiendas en `ajustes`.
- Llave de NotChatbot de solo lectura.
- Revisión de jurídica sobre el tratamiento de datos de clientes.
