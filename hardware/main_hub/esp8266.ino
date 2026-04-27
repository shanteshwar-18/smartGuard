/*
 * SmartGuard — Main Hub Firmware for ESP8266 (NodeMCU)
 * ====================================================
 * Components Active: Servo, I2C LCD, LEDs, Buzzer. 
 * Components Disabled: RFID (Reserved logic kept for future)
 * 
 * Board: NodeMCU 1.0 (ESP-12E Module)
 */

#include <ESP8266WiFi.h>
#include <FirebaseESP8266.h>
#include <SPI.h>
#include <Servo.h>
#include <LiquidCrystal_I2C.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>

// ===================== USER CONFIGURATION =====================
#define WIFI_SSID       "motoedge50fusion_4280"
#define WIFI_PASSWORD   "12345678"
#define FIREBASE_HOST   "smartguard-99d5a-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_AUTH   "sBd2RB4JTuAnuy5b3Mvyacj9SA6eOuvyqJaxeaNj"
// ==============================================================

// ===================== ESP8266 PIN MAPPING =====================
// [I2C LCD] uses default Arduino Wire pins:
//   SCL -> D1 (GPIO5)
//   SDA -> D2 (GPIO4)

// [SERVO MOTOR]
#define SERVO_PIN 2    // D4 (GPIO2) — PWM Signal

// [LEDs & BUZZER] (Moved to completely safe boot pins)
#define BUZZER_PIN 14  // D5 (GPIO14) — Active Buzzer
#define LED_RED    12  // D6 (GPIO12) — Red LED (alert)
#define LED_GREEN  13  // D7 (GPIO13) — Green LED (system ready)

// [LASER TRIPWIRE]
#define LDR_PIN A0          // Analog Pin A0 — Reads voltage from the bare LDR
#define LASER_EMITTER_PIN 16 // D0 (GPIO16) — Powers the KY-008 Laser Module
// ==============================================================

// Firebase objects
FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

// Hardware objects
Servo garageServo;
LiquidCrystal_I2C lcd(0x27, 16, 2);  // Try 0x3F if your screen is blank!

// State variables
bool presenceDetected = false;
bool safetyLockActive = false;
String garageStatus = "closed";
int doorPosition = 0;

// Timing
unsigned long lastLoopTime = 0;
const unsigned long LOOP_INTERVAL = 500;  // 500ms polling

void setup() {
  Serial.begin(115200);
  Serial.println("\nSmartGuard ESP8266 Main Hub Starting...");

  // 1. Initialize LEDs, Buzzer & Laser
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LASER_EMITTER_PIN, OUTPUT); // Controls Laser Power
  pinMode(LDR_PIN, INPUT); // LDR Analog Pin
  
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, LOW);
  digitalWrite(BUZZER_PIN, LOW);

  // 2. Initialize LCD
  Serial.println("[SETUP] Initializing LCD...");
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("SmartGuard");
  lcd.setCursor(0, 1);
  lcd.print("Starting...");

  // 3. Connect to WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print(".");
  }
  Serial.println("\nConnected! IP: " + WiFi.localIP().toString());

  // 4. Firebase setup
  config.host = FIREBASE_HOST;
  config.signer.tokens.legacy_token = FIREBASE_AUTH;
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
  Serial.println("Firebase Connected");

  // 5. Initialize Servo (Start closed)
  Serial.println("[SETUP] Initializing Servo...");
  garageServo.attach(SERVO_PIN);
  garageServo.write(0);

  // 6. Force sync the initial hardware setup back to Firebase
  Firebase.setString(fbdo, "/garage/status", garageStatus);
  Firebase.setInt(fbdo, "/garage/doorPosition", doorPosition);
  Firebase.setString(fbdo, "/garage/command", "none");
  Serial.println("[SETUP] Synced initial CLOSED state to Firebase");

  // Determine initial LED & Laser state based on door status
  if (garageStatus == "open") {
    digitalWrite(LED_GREEN, HIGH);
    digitalWrite(LASER_EMITTER_PIN, LOW); // Laser OFF when open
  } else {
    digitalWrite(LED_GREEN, LOW);
    digitalWrite(LASER_EMITTER_PIN, HIGH); // Laser ON when closed
  }
  
  Serial.println("========================================");
  Serial.println("   SmartGuard System Ready!");
  Serial.println("   (RFID Reader Currently Disabled)");
  Serial.println("========================================");
  
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("SYSTEM READY");
  delay(1500);
}

// ===================== DOOR CONTROL FUNCTIONS =====================

void openDoor() {
  Serial.println("[DOOR] ▲ Opening door...");
  garageStatus = "opening";
  Firebase.setString(fbdo, "/garage/status", "opening");
  updateDisplay();

  for (int pos = 0; pos <= 120; pos++) {
    garageServo.write(pos);
    delay(15);
  }

  garageStatus = "open";
  Firebase.setString(fbdo, "/garage/status", "open");
  Firebase.setInt(fbdo, "/garage/doorPosition", 100);
  digitalWrite(LED_GREEN, HIGH);  // Turn ON Green LED
  digitalWrite(LASER_EMITTER_PIN, LOW); // Turn OFF Laser
  Serial.println("[DOOR] ✓ Door is now OPEN (Laser Deactivated)");
  updateDisplay();
}

void reverseDoor() {
  Serial.println("[SAFETY] ⚠ REVERSING door — human detected mid-close!");
  garageStatus = "opening";
  Firebase.setString(fbdo, "/garage/status", "opening");
  updateDisplay();

  int currentPos = garageServo.read();
  for (int pos = currentPos; pos <= 120; pos++) {
    garageServo.write(pos);
    delay(15);
  }

  garageStatus = "open";
  Firebase.setString(fbdo, "/garage/status", "open");
  Firebase.setInt(fbdo, "/garage/doorPosition", 100);
  updateDisplay();
}

void closeDoor() {
  Serial.println("[DOOR] ▼ Closing door...");
  garageStatus = "closing";
  Firebase.setString(fbdo, "/garage/status", "closing");
  updateDisplay();

  for (int pos = 120; pos >= 0; pos--) {
    // Safety check every step
    if (presenceDetected) {
      reverseDoor();
      activateSafetyLock();
      return;
    }
    garageServo.write(pos);
    delay(15);
  }

  garageStatus = "closed";
  Firebase.setString(fbdo, "/garage/status", "closed");
  Firebase.setInt(fbdo, "/garage/doorPosition", 0);
  digitalWrite(LED_GREEN, LOW);  // Turn OFF Green LED
  digitalWrite(LASER_EMITTER_PIN, HIGH); // Turn ON Laser Tripwire
  Serial.println("[DOOR] ✓ Door is now CLOSED (Laser Activated)");
  updateDisplay();
}

// ===================== NOTIFICATION & ALERTS =====================

void sendNotification(String title, String body) {
  if (WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, "https://fcm.googleapis.com/fcm/send");
  http.addHeader("Authorization", "key=YOUR_FCM_SERVER_KEY");
  http.addHeader("Content-Type", "application/json");

  String payload = "{\"to\":\"/topics/garage_alerts\",\"notification\":{\"title\":\"" + title + "\",\"body\":\"" + body + "\"}}";
  http.POST(payload);
  http.end();
}

void activateSafetyLock() {
  Serial.println("[ALERT] !! SAFETY LOCK ACTIVATED — door blocked");
  Firebase.setBool(fbdo, "/garage/safetyLock", true);
  Firebase.setBool(fbdo, "/alerts/active", true);
  Firebase.setString(fbdo, "/alerts/type", "safety_lock");
  Firebase.setString(fbdo, "/alerts/message", "Human detected - door blocked");
  
  digitalWrite(BUZZER_PIN, HIGH);
  digitalWrite(LED_RED, HIGH);
  digitalWrite(LED_GREEN, LOW);
  delay(2000);
  digitalWrite(BUZZER_PIN, LOW);
}

// ===================== LCD DISPLAY =====================

void updateDisplay() {
  lcd.clear();
  lcd.setCursor(0, 0);

  if (garageStatus == "open") {
    lcd.print("DOOR: OPEN");
  } else if (garageStatus == "closed") {
    lcd.print("DOOR: CLOSED");
  } else if (garageStatus == "opening") {
    lcd.print("DOOR: OPENING...");
  } else if (garageStatus == "closing") {
    lcd.print("DOOR: CLOSING...");
  }

  lcd.setCursor(0, 1);
  if (presenceDetected) {
    lcd.print("HUMAN DETECTED!");
  } else {
    lcd.print("ZONE: CLEAR");
  }
}

// ===================== MAIN LOOP =====================

unsigned long loopCount = 0;

void loop() {
  if (millis() - lastLoopTime < LOOP_INTERVAL) return;
  lastLoopTime = millis();
  loopCount++;

  // 1. Read presence from Firebase (simulating RF nodes)
  if (Firebase.getBool(fbdo, "/garage/presence")) presenceDetected = fbdo.boolData();
  if (Firebase.getBool(fbdo, "/garage/safetyLock")) safetyLockActive = fbdo.boolData();

  // Multi-Node Consensus (TEMPORARILY DISABLED to speed up WiFi)
  int activeNodes = 0;
  /*
  float var1 = 0, var2 = 0, var3 = 0;
  if (Firebase.getFloat(fbdo, "/rssi/node1/variance")) var1 = fbdo.floatData();
  if (Firebase.getFloat(fbdo, "/rssi/node2/variance")) var2 = fbdo.floatData();
  if (Firebase.getFloat(fbdo, "/rssi/node3/variance")) var3 = fbdo.floatData();

  if (var1 > 5.0) activeNodes++;
  if (var2 > 5.0) activeNodes++;
  if (var3 > 5.0) activeNodes++;
  
  if (loopCount % 10 == 0) {
    Serial.printf("[RF] Variance → N1: %.2f | N2: %.2f | N3: %.2f | Active: %d/3\n", var1, var2, var3, activeNodes);
  }
  */
  
  bool confirmedPresence = false; // Forced to false for now to test pure hardware

  // Update Presence State
  if (confirmedPresence != presenceDetected) {
    if (confirmedPresence) {
      Serial.printf("[PRESENCE] !! Human DETECTED — %d nodes active\n", activeNodes);
      updateDisplay();
    } else {
      Serial.println("[PRESENCE] ✓ Area CLEAR — no movement detected");
      
      // Auto-clear safety lock and UI limits
      Firebase.setBool(fbdo, "/garage/safetyLock", false);
      safetyLockActive = false;
      Firebase.setBool(fbdo, "/alerts/active", false);
      Firebase.setString(fbdo, "/alerts/type", "none");
      Firebase.setString(fbdo, "/alerts/message", "");
      
      digitalWrite(LED_RED, LOW);
      digitalWrite(LED_GREEN, HIGH);
      digitalWrite(BUZZER_PIN, LOW);
      updateDisplay();
    }
    Firebase.setBool(fbdo, "/garage/presence", confirmedPresence);
    presenceDetected = confirmedPresence;
  }

  // 2. CHECK LASER TRIPWIRE (ANALOG LDR)
  // Only check for intrusion if the door is fully CLOSED and the laser is actually firing!
  if (garageStatus == "closed") {
    int lightValue = analogRead(LDR_PIN);
    
    // If value drops below 500, the laser beam has been broken!
    if (lightValue < 500) { 
      Serial.println("\n[!!!!!!!!] LASER TRIPWIRE BROKEN [!!!!!!!!]");
      Serial.printf("Raw Light Value dropped to: %d\n", lightValue);
    
    // Alert Firebase (ESP has admin bypass over rules)
    Firebase.setBool(fbdo, "/alerts/active", true);
    Firebase.setString(fbdo, "/alerts/type", "INTRUSION");
    Firebase.setString(fbdo, "/alerts/message", "Laser tripwire broken!");
    
    // Flash Green OFF, just in case
    digitalWrite(LED_GREEN, LOW);
    
    // Alarm Buzzer 5 Times
    for (int i = 0; i < 5; i++) {
      digitalWrite(LED_RED, HIGH);
      digitalWrite(BUZZER_PIN, HIGH);
      delay(300);
      digitalWrite(LED_RED, LOW);
      digitalWrite(BUZZER_PIN, LOW);
      delay(300);
    }
  }
  }

  // 3. Control Commands
  if (Firebase.getString(fbdo, "/garage/command")) {
    String command = fbdo.stringData();

    if (command == "open" && garageStatus != "open") {
      Firebase.setString(fbdo, "/garage/command", "none");
      openDoor();
    }
    else if (command == "close" && !presenceDetected && !safetyLockActive && garageStatus != "closed") {
      Firebase.setString(fbdo, "/garage/command", "none");
      closeDoor();
    } 
    else if (command == "close" && garageStatus == "closed") {
      Firebase.setString(fbdo, "/garage/command", "none");
    }
    else if (command == "close" && (presenceDetected || safetyLockActive)) {
      Firebase.setString(fbdo, "/garage/command", "none");
    }
  }

  // 3. Check for Alerts (Incorrect PIN or Intrusion)
  if (Firebase.getBool(fbdo, "/garage/authFailed")) {
    bool isAuthFailed = fbdo.boolData();
    if (isAuthFailed) {
      Serial.println("\n[!!!!!!!!!!] WRONG PIN DETECTED! [!!!!!!!!!!]");
      
      digitalWrite(LED_GREEN, LOW); // Force green off
      digitalWrite(LED_RED, HIGH);  // Red ON
      digitalWrite(BUZZER_PIN, HIGH); // Beep!
      
      delay(2000); // Hold alert long enough to be noticeable
      
      digitalWrite(BUZZER_PIN, LOW);
      digitalWrite(LED_RED, LOW);
      
      // Auto-clear the error so it doesn't loop
      Firebase.setBool(fbdo, "/garage/authFailed", false);
      Serial.println("[ALERT] Alert auto-cleared securely.");
      
      // Restore green if door was open
      if (garageStatus == "open") {
        digitalWrite(LED_GREEN, HIGH);
      }
    }
  } else {
    // If it fails to read the node from Firebase
    if (loopCount % 20 == 0) {
      Serial.println("[WIFI] Warning: Could not check auth failure node");
    }
  }

  // 4. Heartbeat
  Firebase.setTimestamp(fbdo, "/garage/lastUpdated");

  if (loopCount % 20 == 0) {
    Serial.printf("[HEARTBEAT] Status: %s | Door: %d%% | Presence: %s\n", 
      garageStatus.c_str(), doorPosition, presenceDetected ? "YES" : "NO");
  }

  yield();
}