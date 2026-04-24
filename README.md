# Demo IoT Industrial - Arduino Day LATAM

Demo end-to-end con:
- ESP32 (Edge) enviando telemetria.
- Supabase (PostgreSQL + Realtime) como backend.
- React + Vite como dashboard en tiempo real.

## Estructura

- `supabase/schema.sql`: crea tabla, politicas RLS y publicacion realtime.
- `arduino/esp8266_supabase.ino`: firmware para ESP32 (compatible).
- `src/`: frontend React + Supabase Realtime.
- `.env.example`: variables requeridas para la web.

## 1) Configurar Supabase

1. En Supabase abre **SQL Editor**.
2. Ejecuta `supabase/schema.sql`.
3. Verifica Realtime:
   - Dashboard > Database > Replication > Publications > `supabase_realtime`.
   - Confirma que `public.sensores_data` este incluida.

Proyecto configurado para:
- URL: `https://lhbalfmlctawmfbpccfo.supabase.co`
- Publishable key: `sb_publishable_SxcIq1Z0bZg9NX3yr4DDtg_tlSPXPk5`
- PostgreSQL connection string:
  `postgresql://postgres:[YOUR-PASSWORD]@db.lhbalfmlctawmfbpccfo.supabase.co:5432/postgres`

## 2) Configurar firmware ESP32

1. Abre `arduino/esp8266_supabase.ino` en Arduino IDE.
2. Llena:
   - `WIFI_SSID`
   - `WIFI_PASSWORD`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
3. Carga el sketch a tu ESP32.
4. Abre monitor serial para validar POST cada 10 segundos.

## 3) Configurar dashboard React

1. Copia `.env.example` a `.env`.
2. Completa:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Instala y ejecuta:

```bash
npm install
npm run dev
```

## Build de produccion

```bash
npm run build
```
