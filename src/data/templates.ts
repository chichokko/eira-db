import type { DbmlTemplate } from '../types/dbml';

export const DEFAULT_ECOMMERCE_DBML = `// Tienda en línea — Esquema relacional en DBML

Enum estado_pedido {
  pendiente [note: 'Esperando confirmación de pago']
  pagado
  enviado
  entregado
  cancelado
}

Table clientes {
  id integer [pk, increment]
  nombre varchar(120) [not null]
  correo varchar(160) [not null, unique]
  telefono varchar(30)
  creado_en timestamp [not null, default: \`now()\`]
}

Table categorias {
  id integer [pk, increment]
  nombre varchar(80) [not null, unique]
  slug varchar(80) [not null, unique]
}

Table productos {
  id integer [pk, increment]
  categoria_id integer [not null]
  sku varchar(40) [not null, unique]
  nombre varchar(160) [not null]
  precio decimal(10,2) [not null]
  stock integer [not null, default: 0]
  activo boolean [not null, default: true]
}

Table pedidos {
  id integer [pk, increment]
  cliente_id integer [not null]
  estado estado_pedido [not null, default: 'pendiente']
  total decimal(12,2) [not null]
  direccion_envio text [not null]
  creado_en timestamp [not null, default: \`now()\`]
}

Table detalle_pedido {
  id integer [pk, increment]
  pedido_id integer [not null]
  producto_id integer [not null]
  cantidad integer [not null]
  precio_unitario decimal(10,2) [not null]
}

Table pagos {
  id integer [pk, increment]
  pedido_id integer [not null, unique]
  metodo varchar(40) [not null]
  referencia varchar(100) [unique]
  monto decimal(12,2) [not null]
  pagado_en timestamp
}

Ref: productos.categoria_id > categorias.id
Ref: pedidos.cliente_id > clientes.id
Ref: detalle_pedido.pedido_id > pedidos.id [delete: cascade]
Ref: detalle_pedido.producto_id > productos.id
Ref: pagos.pedido_id - pedidos.id [delete: cascade]
`;

export const ACADEMIC_DBML = `// Gestión académica — Inscripciones y cursos

Enum rol_usuario {
  estudiante
  docente
  administrador
}

Table usuarios {
  id integer [pk, increment]
  correo varchar(160) [not null, unique]
  nombre_completo varchar(140) [not null]
  rol rol_usuario [not null]
}

Table cursos {
  id integer [pk, increment]
  codigo varchar(20) [not null, unique]
  titulo varchar(160) [not null]
  creditos integer [not null]
  docente_id integer [not null]
}

Table periodos {
  id integer [pk, increment]
  nombre varchar(40) [not null, unique]
  fecha_inicio date [not null]
  fecha_fin date [not null]
}

Table inscripciones {
  id integer [pk, increment]
  estudiante_id integer [not null]
  curso_id integer [not null]
  periodo_id integer [not null]
  calificacion decimal(4,2)
  inscrito_en timestamp [not null, default: \`now()\`]
}

Ref: cursos.docente_id > usuarios.id
Ref: inscripciones.estudiante_id > usuarios.id
Ref: inscripciones.curso_id > cursos.id
Ref: inscripciones.periodo_id > periodos.id
`;

export const BLANK_DBML = `// Nuevo esquema DBML

Table usuarios {
  id integer [pk, increment]
  nombre varchar(100) [not null]
  correo varchar(150) [not null, unique]
  creado_en timestamp [default: \`now()\`]
}

Table notas {
  id integer [pk, increment]
  usuario_id integer [not null]
  titulo varchar(120) [not null]
  contenido text
}

Ref: notas.usuario_id > usuarios.id
`;

export const SUPPORT_RECORDS_DBML = `// Mesa de soporte — Ejemplo con Records, Indexes y <? / ?<?

Table "roles" {
  "id" UUID [pk, default: \`gen_random_uuid()\`]
  "code" TEXT [unique, not null]
  "name" TEXT [not null]
  "is_active" BOOLEAN [not null, default: true]
}

Table "users" {
  "id" UUID [pk, default: \`gen_random_uuid()\`]
  "role_id" UUID [not null]
  "username" TEXT [unique, not null]
  "full_name" TEXT [not null]
  "phone_whatsapp" TEXT
  "is_active" BOOLEAN [not null, default: true]
}

Table "tickets" {
  "id" UUID [pk, default: \`gen_random_uuid()\`]
  "ticket_number" BIGINT [unique, increment]
  "status" TEXT [not null, check: \`status IN ('open', 'in_progress', 'resolved', 'closed')\`, default: 'open']
  "priority" TEXT [not null, check: \`priority IN ('low', 'medium', 'high', 'urgent')\`, default: 'medium']
  "summary" TEXT [not null]
  "requester_id" UUID [not null]
  "assignee_id" UUID
  "created_at" TIMESTAMPTZ [not null, default: \`now()\`]

  Indexes {
    (status, priority, created_at [desc]) [name: "idx_tickets_status_priority"]
    requester_id [name: "idx_tickets_requester"]
  }
}

Ref: "roles"."id" <? "users"."role_id"
Ref: "users"."id" <? "tickets"."requester_id"
Ref: "users"."id" ?<? "tickets"."assignee_id"

Records roles(id, code, name, is_active) {
  '00000000-0000-0000-0001-000000000001', 'admin', 'Administrador', true
  '00000000-0000-0000-0001-000000000002', 'client', 'Cliente', true
  '00000000-0000-0000-0001-000000000003', 'support', 'Soporte', true
}

Records users(id, role_id, username, full_name, phone_whatsapp, is_active) {
  '00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0001-000000000001', 'admin_py', 'Carlos Benítez', '+595981111001', true
  '00000000-0000-0000-0003-000000000002', '00000000-0000-0000-0001-000000000002', 'cli_comercial', 'Jorge Villalba', '+595982222002', true
  '00000000-0000-0000-0003-000000000004', '00000000-0000-0000-0001-000000000003', 'sop_sifen', 'María Galeano', '+595981444004', true
}

Records tickets(id, ticket_number, status, priority, summary, requester_id, assignee_id, created_at) {
  '00000000-0000-0000-0004-000000000001', 1, 'in_progress', 'high', 'Error al generar factura electrónica en caja 02', '00000000-0000-0000-0003-000000000002', '00000000-0000-0000-0003-000000000004', '2026-12-28T09:00:00-03:00'
  '00000000-0000-0000-0004-000000000002', 2, 'resolved', 'medium', 'Impresora de remisión sin respuesta en sucursal', '00000000-0000-0000-0003-000000000002', null, '2026-12-28T10:05:00-03:00'
}
`;

export const DBML_TEMPLATES: DbmlTemplate[] = [
  {
    id: 'ecommerce',
    title: 'Tienda en línea',
    description: 'Clientes, catálogo, pedidos, detalle y pagos con estado enum.',
    stats: '6 tablas · 5 relaciones · 1 enum',
    code: DEFAULT_ECOMMERCE_DBML,
  },
  {
    id: 'support',
    title: 'Mesa de soporte',
    description: 'Roles, usuarios y tickets con Records de ejemplo, check e índices.',
    stats: '3 tablas · 3 relaciones · 8 datos',
    code: SUPPORT_RECORDS_DBML,
  },
  {
    id: 'academic',
    title: 'Gestión académica',
    description: 'Usuarios por rol, cursos, periodos e inscripciones con calificaciones.',
    stats: '4 tablas · 4 relaciones · 1 enum',
    code: ACADEMIC_DBML,
  },
  {
    id: 'blank',
    title: 'Esquema inicial',
    description: 'Plantilla mínima con dos tablas relacionadas lista para ampliar.',
    stats: '2 tablas · 1 relación',
    code: BLANK_DBML,
  },
];

export interface DbmlSnippet {
  label: string;
  insert: string;
  cursorOffset?: number;
}

export const DBML_SNIPPETS: DbmlSnippet[] = [
  {
    label: 'Table',
    insert: `\nTable nueva_tabla {\n  id integer [pk, increment]\n  nombre varchar(100) [not null]\n}\n`,
    cursorOffset: -69,
  },
  {
    label: 'Ref:',
    insert: '\nRef: origen.campo_id > destino.id\n',
  },
  {
    label: '[pk]',
    insert: ' [pk, increment]',
  },
  {
    label: '[not null]',
    insert: ' [not null]',
  },
  {
    label: '[unique]',
    insert: ' [unique]',
  },
  {
    label: 'Enum',
    insert: `\nEnum mi_enum {\n  activo\n  inactivo\n}\n`,
  },
  {
    label: 'Records',
    insert: `\nRecords tabla(id, nombre) {\n  1, 'Ejemplo'\n}\n`,
  },
  {
    label: 'Note:',
    insert: "note: 'Descripción'",
  },
  {
    label: '{ }',
    insert: '{\n  \n}',
    cursorOffset: -2,
  },
  {
    label: '[ ]',
    insert: '[]',
    cursorOffset: -1,
  },
  {
    label: '>',
    insert: ' > ',
  },
  {
    label: '-',
    insert: ' - ',
  },
];
