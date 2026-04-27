/*
 * SmartGuard — RF Node Firmware for ESP8266 (NodeMCU)
 * ===================================================
 * This script runs on each RF detection node placed around the garage.
 * It measures WiFi RSSI signal strength variations to detect human presence
 * and writes the data to Firebase for the Main Hub to validate.
 *
 * Board: NodeMCU 1.0 (ESP-12E Module)
 *
 * Required Libraries (install via Arduino Library Manager):
 *   - Firebase ESP8266 Client  (by Mobizt)
 *
 * IMPORTANT: Before flashing each node, change the NODE_ID below!
 *   Node 1 → "node1"   (front-left corner)
 *   Node 2 → "node2"   (front-right corner)
 *   Node 3 → "node3"   (rear center)
 */

#include <ESP8266WiFi.h>
#include <FirebaseESP8266.h>

// ===================== CHANGE THIS PER NODE =====================
#define NODE_ID "node1"   // ⚠️ Change to "node2" or "node3" before flashing each device!
// ================================================================

// ===================== USER CONFIGURATION =====================
// ⚠️ UPDATE THESE 4 VALUES BEFORE FLASHING!
#define WIFI_SSID       "YourWiFiName"
#define WIFI_PASSWORD   "YourWiFiPassword"
#define FIREBASE_HOST   "smartguard-99d5a-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_AUTH   "your-database-secret"
// ==============================================================

// RSSI sliding window for variance calculation
const int WINDOW_SIZE = 20;
float rssiBuffer[WINDOW_SIZE];
int bufferIndex = 0;
bool bufferFull = false;
const float VARIANCE_THRESHOLD = 5.0;

// Firebase objects
FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

// Timing
unsigned long lastReadTime = 0;
const unsigned long READ_INTERVAL = 200;  // 5 readings per second

void setup() {
  Serial.begin(115200);
  Serial.println();
  Serial.print("SmartGuard RF Node [");
  Serial.print(NODE_ID);
  Serial.println("] Starting...");

  // Connect to WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Connected! IP: ");
  Serial.println(WiFi.localIP());
  Serial.print("Initial RSSI: ");
  Serial.println(WiFi.RSSI());

  // Firebase setup
  config.host = FIREBASE_HOST;
  config.signer.tokens.legacy_token = FIREBASE_AUTH;
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);

  Serial.println("Firebase Connected — Node Active!");
}

void loop() {
  // Non-blocking interval
  if (millis() - lastReadTime < READ_INTERVAL) {
    yield();  // Feed the ESP8266 watchdog
    return;
  }
  lastReadTime = millis();

  // Read RSSI (signal strength between this node and the WiFi router)
  float rssi = WiFi.RSSI();

  // Add to sliding window buffer
  rssiBuffer[bufferIndex] = rssi;
  bufferIndex = (bufferIndex + 1) % WINDOW_SIZE;
  if (bufferIndex == 0) bufferFull = true;

  // Calculate variance from the buffer
  int count = bufferFull ? WINDOW_SIZE : bufferIndex;
  if (count == 0) return;  // Safety check

  float sum = 0;
  for (int i = 0; i < count; i++) {
    sum += rssiBuffer[i];
  }
  float mean = sum / count;

  float variance = 0;
  for (int i = 0; i < count; i++) {
    float diff = rssiBuffer[i] - mean;
    variance += diff * diff;
  }
  variance /= count;

  // Debug output
  Serial.print("[");
  Serial.print(NODE_ID);
  Serial.print("] RSSI: ");
  Serial.print(rssi);
  Serial.print(" dBm | Variance: ");
  Serial.print(variance, 2);
  if (variance > VARIANCE_THRESHOLD) {
    Serial.print(" ⚠ MOVEMENT");
  }
  Serial.println();

  // Write to Firebase
  String basePath = "/rssi/" + String(NODE_ID);
  Firebase.setFloat(fbdo, basePath + "/value", rssi);
  Firebase.setFloat(fbdo, basePath + "/variance", variance);
  Firebase.setTimestamp(fbdo, basePath + "/timestamp");

  yield();  // Feed the ESP8266 watchdog
}
