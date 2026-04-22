# SmartGuard IoT System — Complete ESP8266 Hardware Guide

> **Version**: Web App Edition  
> **Target Board**: NodeMCU ESP8266 (ESP-12E Module)  
> **Last Updated**: April 2026

---

## 📋 Table of Contents

1. [System Overview](#1-system-overview)
2. [Complete Parts List](#2-complete-parts-list)
3. [Arduino IDE Setup](#3-arduino-ide-setup)
4. [ESP8266 Pin Reference](#4-esp8266-pin-reference)
5. [Main Hub Wiring Guide](#5-main-hub-wiring-guide)
6. [RF Node Setup](#6-rf-node-setup)
7. [Firebase Configuration](#7-firebase-configuration)
8. [Flashing the Firmware](#8-flashing-the-firmware)
9. [Physical Placement Guide](#9-physical-placement-guide)
10. [Complete System Testing](#10-complete-system-testing)
11. [Troubleshooting](#11-troubleshooting)
12. [How The Full System Works](#12-how-the-full-system-works)

---

## 1. System Overview

SmartGuard is a complete IoT-based smart garage system with 3 synchronized layers:

```
┌──────────────┐     ┌───────────────────┐     ┌──────────────────┐
│  SmartGuard  │────▶│  Firebase RTDB    │◀────│  ESP8266 Main    │
│  Web App     │     │  (Cloud Bridge)   │     │  Hub + RF Nodes  │
│  (Browser)   │◀────│                   │────▶│  (Hardware)      │
└──────────────┘     └───────────────────┘     └──────────────────┘
```

**Data Flow:**
1. User taps **OPEN** in web app → enters PIN → app writes `garage/command = "open"` to Firebase
2. ESP8266 Main Hub polls Firebase every 500ms → reads command → activates servo motor
3. ESP8266 writes `garage/status = "open"` back to Firebase → web app updates instantly
4. RF Nodes continuously measure RSSI variance → detect human presence → prevent unsafe door closing

---

## 2. Complete Parts List

| Component | Qty | Purpose | Approx. Price (INR) |
|-----------|-----|---------|---------------------|
| **NodeMCU ESP8266** (ESP-12E) | 3-4x | 1x Main Hub + 2-3x RF Nodes | ₹200 each |
| **RFID RC522 Module** | 1x | Physical card-based entry | ₹120 |
| **RFID Cards / Key Fobs** | 2-3x | One per authorized user | ₹30 each |
| **SG90 Micro Servo Motor** | 1x | Simulates garage door mechanism | ₹80 |
| **LCD 16x2 with I2C Backpack** | 1x | Status display at garage wall | ₹150 |
| **Red LED** | 1x | Alert indicator | ₹5 |
| **Green LED** | 1x | System ready indicator | ₹5 |
| **Active Buzzer (5V)** | 1x | Audio alerts | ₹20 |
| **330Ω Resistors** | 2x | LED current limiting | ₹5 |
| **Breadboard (full size)** | 1x | Prototyping | ₹80 |
| **Jumper wires (M-M, M-F)** | 40x | All connections | ₹80 |
| **Micro-USB cables** | 4x | One per ESP8266 | ₹100 each |
| **5V USB Power Supply/Hub** | 1x | Power all nodes simultaneously | ₹200 |

**Total Estimated Budget: ₹1,500 – ₹2,000**

---

## 3. Arduino IDE Setup

### Step 1: Install Arduino IDE
Download from https://www.arduino.cc/en/software (version 2.x recommended).

### Step 2: Add ESP8266 Board Support
1. Open Arduino IDE
2. Go to **File → Preferences**
3. In **Additional Boards Manager URLs**, paste:
   ```
   http://arduino.esp8266.com/stable/package_esp8266com_index.json
   ```
4. Go to **Tools → Board → Boards Manager**
5. Search for `esp8266` and install **ESP8266 by ESP8266 Community**

### Step 3: Install Required Libraries
Go to **Sketch → Include Library → Manage Libraries** and install:

| Library Name | Author | Version | Used For |
|-------------|--------|---------|----------|
| `Firebase ESP8266 Client` | Mobizt | Latest | Firebase Realtime Database |
| `MFRC522` | GithubCommunity | 1.4.x | RFID card reader |
| `LiquidCrystal I2C` | Frank de Brabander | 1.1.x | LCD display |
| `ArduinoJson` | Benoit Blanchon | 6.x | JSON parsing |

> **Note:** The `Servo` library is built-in with ESP8266 core — no need to install separately.

### Step 4: Board Settings
Under **Tools**, configure:
- **Board**: `NodeMCU 1.0 (ESP-12E Module)`
- **Upload Speed**: `115200`
- **Flash Size**: `4MB (FS:2MB OTA:~1019KB)`
- **CPU Frequency**: `80 MHz`

---

## 4. ESP8266 Pin Reference

The NodeMCU board has labeled pins (D0-D8) that map to different GPIO numbers. This is **critical** to understand:

```
┌─────────────────────────────────────────┐
│             NodeMCU ESP8266             │
│                                         │
│  Board Label │ GPIO │ Function          │
│──────────────│──────│───────────────────│
│     D0       │  16  │ Green LED         │
│     D1       │   5  │ I2C SCL (LCD)     │
│     D2       │   4  │ I2C SDA (LCD)     │
│     D3       │   0  │ RFID RST          │
│     D4       │   2  │ Servo Signal      │
│     D5       │  14  │ SPI SCLK (RFID)   │
│     D6       │  12  │ SPI MISO (RFID)   │
│     D7       │  13  │ SPI MOSI (RFID)   │
│     D8       │  15  │ SPI SS/CS (RFID)  │
│     RX       │   3  │ Red LED *         │
│     TX       │   1  │ Buzzer *          │
│     3V3      │  —   │ RFID 3.3V Power   │
│     VIN      │  —   │ Servo/LCD 5V      │
│     GND      │  —   │ Common Ground     │
└─────────────────────────────────────────┘

* RX and TX pins are reused. Serial Monitor will not work 
  during active buzzer/LED alerts. This is fine for production.
```

> ⚠️ **IMPORTANT**: The ESP8266 has fewer GPIO pins than ESP32. We reuse the TX (GPIO1) and RX (GPIO3) pins for the buzzer and red LED. This means you **cannot use Serial Monitor** while those components are active. During initial testing, you can temporarily disconnect the buzzer and red LED to use Serial debugging.

---

## 5. Main Hub Wiring Guide

### Component 1: RFID RC522 (SPI Interface)

The RFID module uses the SPI bus. Connect it to the NodeMCU SPI pins:

```
RC522 Pin    →    NodeMCU Pin    →    Wire Color (suggestion)
─────────────────────────────────────────────────────────────
SDA (SS)     →    D8 (GPIO15)   →    Orange
SCK          →    D5 (GPIO14)   →    Yellow
MOSI         →    D7 (GPIO13)   →    Green
MISO         →    D6 (GPIO12)   →    Blue
RST          →    D3 (GPIO0)    →    White
GND          →    GND           →    Black
3.3V         →    3V3           →    Red
```

> 🔴 **CRITICAL**: Power the RC522 from the **3.3V** pin, NOT 5V! Using 5V **will permanently damage** the RFID module.

### Component 2: SG90 Servo Motor

The servo has 3 wires:

```
Servo Wire           →    NodeMCU Pin    →    Notes
───────────────────────────────────────────────────────
Brown/Black (GND)    →    GND           →    Common ground
Red (VCC/Power)      →    VIN (5V)      →    External 5V recommended
Orange/Yellow (Sig)  →    D4 (GPIO2)    →    PWM signal
```

> 💡 **TIP**: If the servo jitters or behaves erratically, power it from an **external 5V source** (separate USB charger) instead of the NodeMCU VIN pin. Always share the GND between the external supply and the NodeMCU.

### Component 3: LCD 16x2 (I2C Interface)

The LCD with I2C backpack only needs 4 wires:

```
LCD I2C Pin    →    NodeMCU Pin    →    Notes
──────────────────────────────────────────────
GND            →    GND           →    Common ground
VCC            →    VIN (5V)      →    Needs 5V
SDA            →    D2 (GPIO4)    →    I2C Data (default Wire)
SCL            →    D1 (GPIO5)    →    I2C Clock (default Wire)
```

> 💡 **TIP**: If the LCD shows nothing, try changing the I2C address from `0x27` to `0x3F` in the code. You can run an I2C scanner sketch to find the correct address.

### Component 4: LEDs

```
LED             →    NodeMCU Pin     →    Notes
────────────────────────────────────────────────
Green LED (+)   →    D0 (GPIO16)    →    Through 330Ω resistor → LED → GND
Red LED (+)     →    RX (GPIO3)     →    Through 330Ω resistor → LED → GND
```

Wiring pattern for each LED:
```
GPIO Pin ──── [330Ω Resistor] ──── [LED Anode (+)] ──── [LED Cathode (-)] ──── GND
```

### Component 5: Active Buzzer

```
Buzzer Pin      →    NodeMCU Pin    →    Notes
────────────────────────────────────────────────
Positive (+)    →    TX (GPIO1)     →    No resistor needed
Negative (-)    →    GND           →    Common ground
```

### Complete Wiring Diagram (Text)

```
                        ┌─────────────────────┐
                        │    NodeMCU ESP8266   │
                        │                     │
   RFID SDA ◄───────── │ D8 (GPIO15)         │
   RFID SCK ◄───────── │ D5 (GPIO14)         │
   RFID MOSI ◄──────── │ D7 (GPIO13)         │
   RFID MISO ◄──────── │ D6 (GPIO12)         │
   RFID RST ◄───────── │ D3 (GPIO0)          │
                        │                     │
   Servo Signal ◄────── │ D4 (GPIO2)          │
                        │                     │
   LCD SDA ◄─────────── │ D2 (GPIO4)          │
   LCD SCL ◄─────────── │ D1 (GPIO5)          │
                        │                     │
   Green LED ◄───────── │ D0 (GPIO16) ──[330Ω]│
   Red LED ◄──────────── │ RX (GPIO3)  ──[330Ω]│
   Buzzer (+) ◄──────── │ TX (GPIO1)          │
                        │                     │
   RFID 3.3V ◄──────── │ 3V3                 │
   Servo VCC ◄──────── │ VIN (5V)            │
   LCD VCC ◄─────────── │ VIN (5V)            │
                        │                     │
   All GNDs ◄────────── │ GND                 │
                        └─────────────────────┘
```

---

## 6. RF Node Setup

RF nodes are the simplest components — they are just bare NodeMCU boards with **no additional wiring**. Each node:
- Connects to your WiFi network
- Measures RSSI (signal strength) between itself and the WiFi router
- Calculates variance over a sliding window of 20 readings
- Writes the RSSI value + variance to Firebase

### What you need per node:
- 1x NodeMCU ESP8266 board
- 1x Micro-USB cable
- 1x USB power source (wall charger or power bank)

### How to configure each node:

**Before flashing each node**, edit the `NODE_ID` in the code:

| Physical Node | Code Change | Location |
|--------------|-------------|----------|
| Node 1 (front-left) | `#define NODE_ID "node1"` | Line 19 of `rf_node_esp8266.ino` |
| Node 2 (front-right) | `#define NODE_ID "node2"` | Line 19 of `rf_node_esp8266.ino` |
| Node 3 (rear-center) | `#define NODE_ID "node3"` | Line 19 of `rf_node_esp8266.ino` |

---

## 7. Firebase Configuration

### Your Project Details
- **Project ID**: `smartguard-99d5a`
- **Database URL**: `smartguard-99d5a-default-rtdb.asia-southeast1.firebasedatabase.app`
- **Region**: Asia Southeast 1

### Getting the Database Secret (Legacy Token)

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project **smartguard-99d5a**
3. Click the **⚙️ gear icon** → **Project Settings**
4. Go to **Service Accounts** tab
5. Click **Database Secrets** (at the bottom)
6. Click **Show** to reveal the secret
7. Copy this string — this is your `FIREBASE_AUTH` value

### Update the Firmware Code

In **both** `esp8266.ino` (main hub) and `rf_node_esp8266.ino`, update these 4 lines:

```cpp
#define WIFI_SSID       "YourActualWiFiName"        // Your home WiFi name
#define WIFI_PASSWORD   "YourActualWiFiPassword"    // Your home WiFi password
#define FIREBASE_HOST   "smartguard-99d5a-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_AUTH   "paste-your-database-secret-here"
```

> ⚠️ The `FIREBASE_HOST` is already pre-configured to your project. Only update `WIFI_SSID`, `WIFI_PASSWORD`, and `FIREBASE_AUTH`.

---

## 8. Flashing the Firmware

### Step 1: Flash the Main Hub

1. Open `hardware/main_hub/esp8266.ino` in Arduino IDE
2. Update WiFi credentials and Firebase Auth (see Section 7)
3. Update `authorizedCards[]` array with your actual RFID card UIDs
4. Connect the NodeMCU to your computer via USB
5. Select the correct port under **Tools → Port** (e.g., COM3, COM5)
6. Click **Upload** (→ arrow button)
7. Wait for "Done uploading" message
8. Open **Serial Monitor** (baud: 115200) to verify:
   ```
   SmartGuard ESP8266 Main Hub Starting...
   Connecting to WiFi.....
   Connected! IP: 192.168.1.105
   Firebase Connected
   RFID Reader: Firmware Version: 0x92 = v2.0
   Setup Complete — System Ready!
   ```

### Step 2: Flash the RF Nodes (one at a time)

1. Open `hardware/rf_node/rf_node_esp8266.ino` in Arduino IDE
2. Set `#define NODE_ID "node1"` for the first node
3. Update WiFi credentials and Firebase Auth
4. Connect the first NodeMCU via USB
5. Upload the code
6. Verify on Serial Monitor:
   ```
   SmartGuard RF Node [node1] Starting...
   Connected! IP: 192.168.1.106
   Initial RSSI: -62
   Firebase Connected — Node Active!
   [node1] RSSI: -63 dBm | Variance: 1.20
   ```
7. **Unplug** the first node
8. Change `NODE_ID` to `"node2"`, connect the second board, and repeat
9. Change `NODE_ID` to `"node3"` for the third board (if using 3 nodes)

### Finding Your RFID Card UIDs

Before adding cards to the `authorizedCards[]` array, you need to discover their UIDs:

1. Flash the main hub code as described above
2. Open Serial Monitor (115200 baud)
3. Tap each RFID card/fob on the RC522 module
4. The Serial Monitor will print: `RFID Scanned: AB12CD34`
5. Copy those hex strings and paste them into the `authorizedCards[]` array in the code
6. Re-upload the code

---

## 9. Physical Placement Guide

### Garage Layout (Top-Down View)

```
  ╔══════════════════════════════════════════════╗
  ║                                              ║
  ║  [Node 1 ESP8266]         [Node 2 ESP8266]   ║
  ║  (front-left corner)      (front-right)      ║
  ║  USB powered              USB powered         ║
  ║                                              ║
  ║              GARAGE  INTERIOR                ║
  ║                                              ║
  ║                                              ║
  ║         [Node 3 ESP8266]                     ║
  ║         (rear center)                        ║
  ║         USB powered                          ║
  ║                                              ║
  ╠══════════════════════════════════════════════╣
  ║  GARAGE DOOR AREA                            ║
  ╠══════════════════════════════════════════════╣
  ║                                              ║
  ║  [RFID Reader + LCD]     [ESP8266 Main Hub]  ║
  ║  (mounted on wall,       (inside, near door  ║
  ║   accessible from         mechanism)          ║
  ║   outside)                                   ║
  ╚══════════════════════════════════════════════╝
```

### Placement Rules

| Component | Placement | Reason |
|-----------|-----------|--------|
| Main Hub | Inside garage, near the door motor | Short wires to servo, RFID, LCD |
| RFID Reader | On wall **outside** the garage | Users need to access it to open |
| LCD Display | Next to RFID reader, outside | Shows status without opening the door |
| Node 1 | Front-left corner, elevated | Triangulation angle coverage |
| Node 2 | Front-right corner, elevated | Cross-reference with Node 1 |
| Node 3 | Rear center wall | Covers blind spot behind vehicles |

### Key Spacing Rules
- Minimum **1.5 meters** between any two RF nodes
- Nodes should be at **chest height** (~1.2m) for optimal human detection
- Keep nodes away from metal surfaces (interferes with RSSI readings)
- All nodes and the Main Hub must connect to the **same WiFi network**

---

## 10. Complete System Testing

Power up all nodes and the main hub. Open the SmartGuard web app in your mobile browser.

### Test 1: Web App → Hardware Sync
| Action | Expected Result |
|--------|----------------|
| Tap **OPEN** in web app | Enter PIN → servo rotates to 90° → LCD shows "OPEN" → web app shows green status |
| Tap **CLOSE** in web app | Confirm dialog → servo rotates back to 0° → LCD shows "CLOSED" |
| Check Firebase Console | `garage/status` should update in real-time |

### Test 2: RFID Physical Override
| Action | Expected Result |
|--------|----------------|
| Tap **authorized** card on RC522 | Servo opens/closes → log appears in web app → Serial shows "Authorized Card!" |
| Tap **unknown** card on RC522 | Red LED on → 3 beeps → alert banner in web app → log shows "UNAUTHORIZED_RFID" |

### Test 3: Presence Detection (RF Nodes)
| Action | Expected Result |
|--------|----------------|
| Walk between RF nodes | RSSI variance spikes → `garage/presence = true` when 2+ nodes agree |
| Stand still / leave area | Variance drops → `garage/presence = false` → safety lock clears |
| Try closing when presence detected | CLOSE button shows "LOCKED" in web app → command blocked |

### Test 4: Safety Lock Scenario
| Action | Expected Result |
|--------|----------------|
| Start closing the door | Servo begins rotating closed |
| Walk into garage mid-close | Servo **reverses** → safety lock activates → buzzer sounds → web app alert |

### Test 5: ESP8266 Heartbeat
| Action | Expected Result |
|--------|----------------|
| Main Hub running | Web app dashboard shows ESP32 Status: "Online" (green) |
| Unplug Main Hub | After 30 seconds, web app shows ESP32 Status: "Offline" (red) |
| Plug Main Hub back in | Status returns to "Online" within seconds |

---

## 11. Troubleshooting

### WiFi Issues

| Problem | Solution |
|---------|----------|
| "Connecting to WiFi........" never stops | Double-check SSID and password (case-sensitive!). Ensure your router is 2.4GHz (ESP8266 does NOT support 5GHz). |
| WiFi disconnects randomly | Add `WiFi.setAutoReconnect(true);` after `WiFi.begin()`. Move ESP8266 closer to router. |
| Multiple ESP8266s on same network | This is fine! Each gets a unique IP. No conflicts. |

### Firebase Issues

| Problem | Solution |
|---------|----------|
| Firebase timeout | Check `FIREBASE_HOST` — must NOT include `https://` prefix. Just the hostname. |
| "Permission denied" | Check your database rules in Firebase Console match `database.rules.json`. |
| Database secret not working | Make sure you're using the **Database Secret** (legacy), not the Web API Key. |
| Data not appearing | Open Firebase Console → Realtime Database and manually check if nodes like `rssi/node1/value` exist. |

### RFID Issues

| Problem | Solution |
|---------|----------|
| RC522 not detected | Check SPI wiring (especially SS → D8, RST → D3). Ensure 3.3V power (NOT 5V!). |
| Card reads but UID is wrong | The hex might have leading zeros. Enable the leading-zero padding in code (already done in our firmware). |
| "RFID Reader: Firmware Version: 0x00" | Bad connection. Reseat all SPI wires. Try a different RC522 module. |

### Servo Issues

| Problem | Solution |
|---------|----------|
| Servo doesn't move | Check signal wire is on D4 (GPIO2). Ensure the servo gets 5V power. |
| Servo jitters constantly | Power from an external 5V supply (not NodeMCU VIN). Share GND. |
| Servo moves to wrong angle | The `write(0)` to `write(90)` range may need adjusting. Some servos use 0-180. |

### LCD Issues

| Problem | Solution |
|---------|----------|
| LCD blank / no backlight | Check I2C address: try changing `0x27` to `0x3F` in the code. |
| LCD shows garbled text | Wrong I2C address. Run an I2C scanner sketch to find the correct one. |
| LCD works but flickers | Power the LCD from external 5V, not NodeMCU VIN. |

### Buzzer/LED Issues

| Problem | Solution |
|---------|----------|
| Serial Monitor shows garbage | The TX/RX pins are shared with buzzer/LED. Disconnect them to use Serial. |
| Green LED doesn't light | Check resistor polarity. LED anode (+, longer leg) goes toward the GPIO pin. |

---

## 12. How The Full System Works

### Scenario A: Normal Open via Web App
```
User opens web app in browser
    ↓
User taps OPEN button
    ↓
Web app asks for 4-digit PIN
    ↓
PIN verified locally (localStorage)
    ↓
Web app writes: garage/command = "open" to Firebase
    ↓
ESP8266 Main Hub polls Firebase (every 500ms)
    ↓
Reads command = "open" → calls openDoor()
    ↓
Servo rotates 0° → 90° step-by-step
    ↓
Firebase updated: status = "open", doorPosition = 100, command = "none"
    ↓
Web app detects status change → UI updates instantly
    ↓
FCM notification: "Garage Opened — Your garage was opened via app"
```

### Scenario B: Open via RFID Card
```
User taps physical RFID card on RC522
    ↓
ESP8266 reads card UID → checks authorizedCards[] array
    ↓
If authorized → openDoor() → writes log to Firebase
    ↓
Web app Activity Logs update in real-time
    ↓
If unauthorized → triggerIntruderAlert()
    ↓
Red LED on → 3 buzzer beeps → Firebase alerts/active = true
    ↓
Web app shows red alert banner immediately
```

### Scenario C: Safety Lock (Human Detection)
```
Door starts closing (servo rotating 90° → 0°)
    ↓
Person walks into garage
    ↓
RF Node 1: RSSI variance spikes above 5.0
RF Node 2: RSSI variance spikes above 5.0
RF Node 3: RSSI variance stays low
    ↓
Main Hub reads 2 active nodes (≥ 2 required) → confirmedPresence = true
    ↓
closeDoor() detects presenceDetected → calls reverseDoor()
    ↓
Servo reverses back to 90° (OPEN)
    ↓
activateSafetyLock() → Firebase: safetyLock = true, alert raised
    ↓
Web app: CLOSE button disabled, shows "LOCKED"
Web app: Red alert banner appears
    ↓
When person leaves → variance drops → presence cleared → safety lock removed
```

---

## Quick Reference Card

```
╔═══════════════════════════════════════════════╗
║        SMARTGUARD ESP8266 QUICK REFERENCE      ║
╠═══════════════════════════════════════════════╣
║                                               ║
║  RFID RC522:                                  ║
║    SDA→D8  SCK→D5  MOSI→D7  MISO→D6  RST→D3 ║
║    Power: 3.3V (NOT 5V!)                      ║
║                                               ║
║  Servo: Signal→D4  Power→VIN  GND→GND        ║
║                                               ║
║  LCD I2C: SDA→D2  SCL→D1  VCC→VIN  GND→GND  ║
║                                               ║
║  Green LED: D0 → 330Ω → LED → GND            ║
║  Red LED:   RX → 330Ω → LED → GND            ║
║  Buzzer:    TX → Buzzer(+)  GND → Buzzer(-)  ║
║                                               ║
║  Firebase Host: smartguard-99d5a-default-     ║
║    rtdb.asia-southeast1.firebasedatabase.app  ║
║                                               ║
║  RF Nodes: Just NodeMCU + USB power           ║
║    Change NODE_ID before flashing each one    ║
║                                               ║
╚═══════════════════════════════════════════════╝
```

---

**Good luck with your build! 🚀**

If the web app is running at `http://localhost:5173/` and your ESP8266 boards are flashed and powered, you should see everything sync in real-time. Test the RFID first, then close the door via the web app to confirm end-to-end connectivity.
