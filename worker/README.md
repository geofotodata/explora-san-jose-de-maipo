# Administración separada de Explora Maipo (laboratorio)

**No desplegar sobre el Monitor ZOIT ni sobre la guía publicada.** Esta rama contiene la implementación funcional probada localmente, no una aplicación Cloudflare ya activa.

## Modelo de permisos y publicación

- Consulta pública: `GET /api/public`, solo la versión aprobada, sin cookies ni datos personales.
- Editor: accede con Cloudflare Access y una lista explícita de correos, puede guardar un borrador.
- Administrador: puede guardar y publicar la revisión; la publicación controla la revisión base y crea un registro de auditoría en D1.
- El Worker verifica la firma RS256 del JWT de Access, emisor, audiencia, vigencia y lista de correos; no confía en una cabecera de email sin firma.
- El editor no puede publicar, un borrador no se devuelve al público y las escrituras requieren el origen de la administración. No ingresar datos personales en ningún campo. Los campos de la proyección pública se seleccionan explícitamente.

## Preparación de un laboratorio en Cloudflare

1. Crear una base D1 **nueva y exclusiva**, por ejemplo `explora-maipo-ops-lab`; aplicar `worker/schema.sql` con Wrangler o el editor de SQL de D1. No reutilizar bases de otros proyectos.
2. Copiar `worker/wrangler.example.toml` a la raíz como `wrangler.explora.toml`. Completar ID D1, dominio del equipo Access y audiencia de la aplicación Access. El ejemplo deshabilita workers.dev para que no haya exposición accidental.
3. Crear una aplicación Access para las rutas del **administrador** y `/api/admin/*`, con PIN por correo o el proveedor de identidad apropiado. Mantener pública exclusivamente `/api/public`. Identificar primero el hostname de laboratorio; no cambiar DNS ni rutas de producción. Configurar las allowlists privadas `ADMIN_EMAILS` y `EDITOR_EMAILS` como secretos/variables protegidas (correos separados por comas). No guardar credenciales en Git.
4. Instalar Wrangler en un entorno autorizado y desplegar con el config separado. Confirmar desde una sesión no autenticada que el administrador y la API privada responden 401 o pared de Access; verificar también API pública sin sesión y su ausencia de borradores.
5. Iniciar sesión con el administrador autorizado; revisar el borrador de referencia. Guardar una prueba, verificar editor sin permisos de publicación, publicar solo datos verificados. Los dos cierres iniciales se vuelven "sin información verificada" cuando vence la fecha de revisión, no se convierten en reapertura.
6. En la propuesta de frontend configurar `operations-config.js` con la URL HTTPS de `/api/public` del laboratorio. No cambiar el archivo de main hasta aprobar las pruebas con municipio. Si falla el servicio, el sitio muestra la información como no revalidada y nunca ofrece el último estado como garantía de acceso.

## Monitor de fuentes (opcional, no editor automático)

El cron propuesto revisa páginas institucionales dos veces al día (12 y 21 UTC; ajustar por cambios de hora). Conserva el hash de texto normalizado, consulta y disponibilidad. Una diferencia activa una revisión humana en el panel de fuentes. Un fallo activa "fuente no disponible". No interpreta un comunicado, no genera estados de apertura/cierre, no copia texto al catálogo y no publica nada. Los enlaces directos y la información de cada medida se ingresan tras revisar la fuente original. La revisión de fuentes no sustituye monitoreo de emergencias en tiempo real.

## Contrato de la información operativa

`data/operations.json` es una semilla fechada del 30/12/2026. Incluye dos cierres verificados en sus recintos específicos (CONAF y Parque Cordillera), alerta regional oficial de calor y cinco referencias de oferta cultural/turística con fuentes públicas. La oferta publicada no acredita disponibilidad del día, formalización ni apertura de vías; no es directorio exhaustivo. Los estados se definen por lugar/recinto, no por localidad completa. Fecha de revisión máxima 48 h después del cotejo; el fin de un aviso no confirma reapertura. Los cierres anteriores permanecen visibles como antecedentes con fecha, no como estado actual. La decisión institucional de publicación está separada de la edición.

El sistema no distribuye datos privados, ni reproduce catastro técnico o datos de emprendimientos cuyo uso esté pendiente. No incluye teléfono ni dirección de personas naturales. El mapa representa puntos de referencia y la ZOIT oficial; no se dibujan tramos cerrados sin geometría verificada.

## Pruebas y reversión

`node --test scripts/test_operations.cjs worker/test-worker.mjs` (Node 24; sqlite local prueba el contrato D1, no sustituye la prueba de despliegue). `python -m unittest discover -s scripts -p test_site.py -v` y `python -m unittest discover -s scripts -p test_marker_style.py -v`. Prueba navegador: `python -m http.server 8777` y, desde otra terminal con Playwright instalado, `node scripts/test_browser.cjs`.
La rama se puede descartar sin afectar producción. En caso de despliegue, desactivar el Worker/cron aislado y conservar auditoría. Nunca hacer force-push a main.
