# Especificación — Órdenes de trabajo para taller (v1)

## 1. Objetivo
Aplicación web para gestionar las órdenes de trabajo de un solo taller. Permite registrar órdenes, asignarlas a mecánicos, seguir su estado y conservar un historial de cambios. No incluye funcionalidades para clientes finales en la v1.

## 2. Usuarios y roles
El sistema lo usa únicamente el personal del taller. No existe acceso para clientes en la v1.

### 2.1 Admin (jefe/recepción)
- Crea órdenes de trabajo.
- Registra datos de cliente y vehículo.
- Asigna y quita mecánicos de una orden.
- Cambia estados y corrige estados cuando sea necesario.
- Marca órdenes como entregadas.
- Cancela órdenes (con motivo obligatorio).
- Edita datos de la orden mientras no esté Entregada ni Cancelada.
- Crea usuarios, los desactiva/reactiva y restablece contraseñas.
- Ve todas las órdenes.

### 2.2 Mecánico
- Ve solo las órdenes que tiene asignadas.
- Cambia el estado de sus órdenes asignadas entre: En reparación, Esperando pieza y Listo.
- Añade notas a sus órdenes asignadas.
- No crea órdenes, no edita datos de cliente/vehículo/problema/prioridad y no gestiona usuarios.

## 3. Alcance y límites (v1)
- Un solo taller.
- Aplicación web responsive (usable en PC y móvil).
- Interfaz en español.
- Login obligatorio. Sin registro público.
- Sin modo offline.
- Sin app nativa.
- Fuera de alcance en v1: acceso de clientes, costos, repuestos, inventario, facturación, pagos, notificaciones, impresión, exportación y reportes.

## 4. Acceso y gestión de usuarios
- Autenticación con nombre de usuario y contraseña.
- El admin crea las cuentas de usuario (no hay registro público ni recuperación por email).
- El admin puede desactivar y reactivar usuarios. Los usuarios no se borran, para conservar la trazabilidad del historial.
- El admin puede restablecer la contraseña de un usuario mediante una contraseña temporal.
- Al iniciar sesión con una contraseña temporal, el usuario debe cambiarla antes de continuar.
- Un usuario desactivado no puede iniciar sesión.

## 5. Orden de trabajo

### 5.1 Datos de la orden
**Obligatorios al crear:**
- Nombre del cliente.
- Teléfono del cliente.
- Matrícula del vehículo.
- Marca del vehículo.
- Modelo del vehículo.
- Problema reportado.

**Automáticos:**
- Número de orden (identificador único).
- Estado inicial: Recibido.
- Prioridad inicial: Normal.
- Fecha y hora de creación.
- Historial de cambios.

**Opcionales:**
- Año del vehículo.
- Mecánico(s) asignado(s): se puede asignar después de crear la orden, pero es obligatorio tener al menos un mecánico asignado para pasar a En reparación.
- Notas.
- Fecha y hora de entrega: se completa al marcar la orden como Entregada.

### 5.2 Asignación de mecánicos
- Una orden puede tener varios mecánicos asignados.
- Solo el admin asigna y quita mecánicos.
- Cualquiera de los mecánicos asignados puede cambiar el estado (dentro de los permisos definidos) y añadir notas.

## 6. Estados y flujo

### 6.1 Estados
- Recibido
- En reparación
- Esperando pieza
- Listo
- Entregado
- Cancelada

### 6.2 Flujo principal
`Recibido -> En reparación -> Listo -> Entregado`

- Desde **En reparación** se puede pasar a **Esperando pieza**.
- Desde **Esperando pieza** se vuelve a **En reparación**.

### 6.3 Reglas de transición y permisos
- **Admin**:
  - Crea la orden (queda en Recibido).
  - Asigna mecánico(s).
  - Puede marcar como Entregado.
  - Puede cancelar.
  - Puede corregir estados (respetando las reglas de estados finales).
- **Mecánico** (solo en sus órdenes asignadas):
  - Puede mover la orden entre En reparación, Esperando pieza y Listo.
  - No puede marcar como Entregado ni Cancelar.
- Para pasar a **En reparación** debe existir al menos un mecánico asignado.
- Una orden en estado **Entregado** o **Cancelada** es final: no admite más cambios de estado ni ediciones.

### 6.4 Cancelación
- El admin puede cancelar desde: Recibido, En reparación, Esperando pieza o Listo.
- No se puede cancelar una orden Entregada.
- El motivo de cancelación es obligatorio.
- El motivo, quién canceló y cuándo quedan registrados en el historial.
- Una orden Cancelada no se reabre; si se requiere continuar el trabajo, se crea una nueva orden.

## 7. Edición de datos
- El admin puede editar datos de cliente, vehículo, problema reportado, prioridad y mecánicos asignados mientras la orden no esté Entregada ni Cancelada.
- Cada edición queda registrada en el historial con: campo modificado, valor anterior, valor nuevo, usuario que realizó el cambio y fecha/hora.
- El mecánico no puede editar estos datos; solo puede cambiar estados (según permisos) y añadir notas.

## 8. Notas e indicación de piezas
- Los mecánicos asignados y el admin pueden añadir notas a la orden.
- No se gestionan repuestos ni inventario en v1. Si falta una pieza, el mecánico debe indicarlo en una nota al pasar la orden a "Esperando pieza".

## 9. Historial y trazabilidad
- Cada orden mantiene un historial cronológico.
- Se registra en el historial: creación de la orden, cambios de estado, asignación/retirada de mecánicos, ediciones de datos, notas añadidas y cancelación.
- Cada evento del historial guarda como mínimo: acción/tipo de evento, detalle (incluyendo valor anterior/nuevo cuando aplique), usuario que lo realizó y fecha/hora.
- El historial es de consulta y no se modifica.

## 10. Consultas y vistas

### 10.1 Listado de órdenes
- Listado con filtros por: estado, mecánico y prioridad.
- Búsqueda por: matrícula, nombre de cliente y número de orden.
- Por defecto el listado oculta órdenes en estado Entregado y Cancelada (deben poder consultarse mediante filtro).
- El mecánico ve únicamente sus órdenes asignadas; el admin ve todas.

### 10.2 Detalle de orden
- Muestra los datos de la orden, mecánicos asignados, estado actual y el historial completo de eventos.

### 10.3 Actualización en tiempo real
- El tablero/listado y el detalle de la orden se actualizan en tiempo real para reflejar cambios realizados por otros usuarios (por ejemplo, cambios de estado, asignaciones o nuevas notas) sin necesidad de recargar la página manualmente.

## 11. Requisitos no funcionales mínimos
- Acceso restringido: todas las funciones requieren inicio de sesión.
- Control de permisos por rol aplicado en todas las acciones.
- Interfaz responsive para uso en PC y móvil.
- Idioma de la interfaz: español.
- Consistencia de datos: no se permiten cambios en órdenes Entregadas o Canceladas.

## 12. Fuera de alcance (v1)
- Portal o acceso para clientes.
- Costos, presupuestos, facturación y pagos.
- Gestión de repuestos e inventario.
- Notificaciones (email, SMS, push).
- Impresión, exportación de datos y reportes.
- Modo offline y aplicación nativa.

## 13. Evolución prevista
- **v2:** fotos en la orden y enlace de consulta para el cliente.
- **v3:** repuestos, presupuesto y métricas.
