-- Aplicación del equipo, etapa 1. Ejecutar completo en el SQL Editor de un proyecto NUEVO de Supabase.
-- El navegador nunca consulta la base: todo pasa por /api con la clave de servicio. RLS queda activo y sin políticas.
begin;
create table public.perfiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  correo text not null unique check (correo = lower(correo)),
  nombre text not null,
  rol text not null check (rol in ('admin','servicio','consulta')),
  activo boolean not null default true,
  debe_cambiar boolean not null default true,
  sesion integer not null default 1,
  creado_en timestamptz not null default now()
);
create table public.casos (
  id bigint generated always as identity primary key,
  clave text unique,                       -- identificador en el sistema de origen (Shopify, correo, NotChatbot)
  tipo text not null check (tipo in ('pedido','caso','chat','resena')),
  referencia text,
  quien text not null,
  canal text not null,
  tienda text,
  etapa text check (etapa in ('Sin tienda','Sin guía','Sin recoger','En ruta','Entregado')),
  tema text,
  detalle text not null,
  accion text,
  respuesta text,
  sugerida text,
  motivo_sugerencia text,
  estrellas smallint check (estrellas between 1 and 5),
  prioridad smallint not null default 2 check (prioridad between 1 and 3),
  estado text not null default 'pendiente' check (estado in ('pendiente','gestion','resuelto')),
  vence date not null,
  legal date,
  recibido_en timestamptz not null default now(),
  primera_respuesta_en timestamptz,
  resuelto_en timestamptz,
  resuelto_por uuid references public.perfiles(user_id),
  version integer not null default 1,
  actualizado_en timestamptz not null default now(),
  check ((tipo = 'pedido') = (etapa is not null)),
  check ((estado = 'resuelto') = (resuelto_en is not null))
);
create index casos_abiertos on public.casos (vence) where estado <> 'resuelto';
create index casos_recibido on public.casos (recibido_en);
create index casos_resuelto on public.casos (resuelto_en);
create index casos_resuelto_por on public.casos (resuelto_por);
create table public.movimientos (
  id bigint generated always as identity primary key,
  caso_id bigint not null references public.casos(id) on delete cascade,
  texto text not null,
  usuario uuid references public.perfiles(user_id),   -- nulo = lo hizo el sistema
  creado_en timestamptz not null default now()
);
create index movimientos_caso on public.movimientos (caso_id, id desc);
create index movimientos_usuario on public.movimientos (usuario);
create table public.ajustes (clave text primary key, valor jsonb not null);
create table public.intentos (id bigint generated always as identity primary key, correo text not null, creado_en timestamptz not null default now());
create index intentos_correo on public.intentos (correo, creado_en);

insert into public.ajustes values
  ('plazos', '{"cliente":1,"tienda":2,"sin_tienda":1,"sin_guia":1,"sin_recoger":1,"ruta_bogota":3,"ruta_resto":6,"meta_minutos":15}'),
  ('tiendas', '["Tienda Norte","Tienda Centro","Tienda Occidente","Outlet Sur","Bodega virtual"]');

-- Guarda el cambio y su historial en una sola operación. Devuelve nulo si otra persona lo cambió antes.
create function public.gestionar(p_id bigint, p_version integer, p_cambios jsonb, p_movimientos jsonb, p_usuario uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare v public.casos; n public.casos;
begin
  select * into v from public.casos where id = p_id and version = p_version for update;
  if not found then return null; end if;
  n := jsonb_populate_record(v, p_cambios - 'id' - 'clave' - 'tipo' - 'version' - 'recibido_en');
  update public.casos set tienda = n.tienda, etapa = n.etapa, detalle = n.detalle, accion = n.accion, respuesta = n.respuesta,
    prioridad = n.prioridad, estado = n.estado, vence = n.vence, primera_respuesta_en = n.primera_respuesta_en,
    resuelto_en = n.resuelto_en, resuelto_por = n.resuelto_por, version = v.version + 1, actualizado_en = now()
    where id = p_id returning * into n;
  insert into public.movimientos (caso_id, texto, usuario)
    select p_id, t, p_usuario from jsonb_array_elements_text(p_movimientos) with ordinality as x(t, o) order by o;
  return to_jsonb(n);
end $$;
create function public.crear_caso(p_caso jsonb, p_texto text, p_usuario uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare c public.casos := jsonb_populate_record(null::public.casos, p_caso); n public.casos;
begin
  insert into public.casos (tipo, quien, canal, tienda, tema, detalle, accion, prioridad, vence, legal)
    values (c.tipo, c.quien, c.canal, c.tienda, c.tema, c.detalle, c.accion, c.prioridad, c.vence, c.legal) returning * into n;
  insert into public.movimientos (caso_id, texto, usuario) values (n.id, p_texto, p_usuario);
  return to_jsonb(n);
end $$;

alter table public.perfiles enable row level security;
alter table public.casos enable row level security;
alter table public.movimientos enable row level security;
alter table public.ajustes enable row level security;
alter table public.intentos enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on function public.gestionar(bigint, integer, jsonb, jsonb, uuid), public.crear_caso(jsonb, text, uuid) from public, anon, authenticated;
grant select, insert, update, delete on public.perfiles, public.casos, public.movimientos, public.ajustes, public.intentos to service_role;
grant execute on function public.gestionar(bigint, integer, jsonb, jsonb, uuid), public.crear_caso(jsonb, text, uuid) to service_role;
commit;
