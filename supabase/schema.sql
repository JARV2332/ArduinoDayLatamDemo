-- 1) Crear tabla para telemetria IoT
create table if not exists public.sensores_data (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  dispositivo_id text not null,
  temperatura numeric not null,
  humedad numeric not null
);

-- 2) (Recomendado) indice para consultas por fecha
create index if not exists idx_sensores_data_created_at
  on public.sensores_data (created_at desc);

-- 3) Habilitar RLS y politica de insercion para rol anon
alter table public.sensores_data enable row level security;

create policy "anon_insert_sensores_data"
on public.sensores_data
for insert
to anon
with check (true);

-- 4) Politica de lectura para dashboard (anon)
create policy "anon_select_sensores_data"
on public.sensores_data
for select
to anon
using (true);

-- 5) Realtime: agregar tabla a la publicacion realtime de Supabase
alter publication supabase_realtime add table public.sensores_data;

-- Nota:
-- Si esta sentencia falla porque la tabla ya existe en la publicacion,
-- habilitalo desde Dashboard > Database > Replication > Publications > supabase_realtime.
