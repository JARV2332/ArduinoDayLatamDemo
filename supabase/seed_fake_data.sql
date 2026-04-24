-- Seed de datos fake para pruebas del dashboard
-- Ejecuta este script en Supabase SQL Editor

-- 1) Inserta historial (30 registros simulados)
insert into public.sensores_data (created_at, dispositivo_id, temperatura, humedad)
select
  now() - (interval '10 seconds' * gs),
  (array['esp8266-demo-01', 'esp8266-demo-02', 'wemos-lab-01'])[1 + floor(random() * 3)::int],
  (20 + random() * 12)::numeric(5, 2), -- 20.00 a 32.00 C
  (35 + random() * 50)::numeric(5, 2)  -- 35.00 a 85.00 %
from generate_series(30, 1, -1) as gs;

-- 2) Inserta un dato "en vivo" para disparar Realtime
insert into public.sensores_data (dispositivo_id, temperatura, humedad)
values ('esp8266-demo-01', 27.40, 58.20);

-- 3) Verificacion rapida
select *
from public.sensores_data
order by created_at desc
limit 10;
