#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
// Opcional para lectura real del sensor:
// #include <DHT.h>

// ========================
// CONFIGURACION
// ========================
const char* WIFI_SSID = "TU_WIFI_SSID";
const char* WIFI_PASSWORD = "TU_WIFI_PASSWORD";

const char* SUPABASE_URL = "https://lhbalfmlctawmfbpccfo.supabase.co";
const char* SUPABASE_ANON_KEY = "sb_publishable_SxcIq1Z0bZg9NX3yr4DDtg_tlSPXPk5";
const char* DISPOSITIVO_ID = "esp32-demo-01";

// Si usas DHT22 real:
// #define DHTPIN 4
// #define DHTTYPE DHT22
// DHT dht(DHTPIN, DHTTYPE);

unsigned long previousMillis = 0;
const unsigned long intervaloEnvioMs = 10000;

void conectarWiFi() {
  Serial.print("Conectando a WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("WiFi conectado. IP: ");
  Serial.println(WiFi.localIP());
}

float leerTemperatura() {
  // Para sensor real DHT:
  // float t = dht.readTemperature();
  // if (isnan(t)) return 0.0;
  // return t;

  // Simulacion para demo
  return 22.0 + (random(0, 70) / 10.0);  // 22.0 - 29.0 C aprox
}

float leerHumedad() {
  // Para sensor real DHT:
  // float h = dht.readHumidity();
  // if (isnan(h)) return 0.0;
  // return h;

  // Simulacion para demo
  return 45.0 + (random(0, 350) / 10.0); // 45.0 - 80.0 % aprox
}

void enviarASupabase(float temperatura, float humedad) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi desconectado, reintentando...");
    conectarWiFi();
    return;
  }

  String endpoint = String(SUPABASE_URL) + "/rest/v1/sensores_data";
  String payload = "{";
  payload += "\"dispositivo_id\":\"" + String(DISPOSITIVO_ID) + "\",";
  payload += "\"temperatura\":" + String(temperatura, 2) + ",";
  payload += "\"humedad\":" + String(humedad, 2);
  payload += "}";

  WiFiClientSecure client;
  client.setInsecure();  // Demo: omite validacion de certificado

  HTTPClient http;
  if (!http.begin(client, endpoint)) {
    Serial.println("No se pudo iniciar HTTPClient");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", "Bearer " + String(SUPABASE_ANON_KEY));
  http.addHeader("Prefer", "return=minimal");

  int httpCode = http.POST(payload);
  String response = http.getString();

  Serial.println("--------- POST Supabase ---------");
  Serial.print("Payload: ");
  Serial.println(payload);
  Serial.print("HTTP code: ");
  Serial.println(httpCode);
  Serial.print("Response: ");
  Serial.println(response);
  Serial.println("---------------------------------");

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(100);
  randomSeed(micros());

  // dht.begin(); // Descomenta si usas DHT real
  conectarWiFi();
}

void loop() {
  unsigned long currentMillis = millis();

  if (currentMillis - previousMillis >= intervaloEnvioMs) {
    previousMillis = currentMillis;

    float temperatura = leerTemperatura();
    float humedad = leerHumedad();

    enviarASupabase(temperatura, humedad);
  }
}
