import { useEffect, useState, useCallback } from "react";
import { ref, onValue, set, serverTimestamp } from "firebase/database";
import { db } from "../firebase";
import type { FirebaseAlertsState, FirebaseGarageState } from "../types";
import { ShieldAlert, Unlock, Lock, AlertTriangle, Activity, Wifi, Clock, UserCheck, RotateCcw } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import "./Dashboard.css";
import { useNavigate } from "react-router-dom";

export default function Dashboard() {
  const [garage, setGarage] = useState<FirebaseGarageState | null>(null);
  const [alerts, setAlerts] = useState<FirebaseAlertsState | null>(null);
  const [authBottomSheet, setAuthBottomSheet] = useState<{ isOpen: boolean; action: (() => void) | null }>({ isOpen: false, action: null });
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [commandPending, setCommandPending] = useState(false);
  const [commandSentAt, setCommandSentAt] = useState<number>(0);
  const [now, setNow] = useState(Date.now());

  const navigate = useNavigate();

  // Tick every second so timers update (trusted session, online status, etc.)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const garageRef = ref(db, "garage");
    const alertsRef = ref(db, "alerts");

    const unsubGarage = onValue(garageRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val() as FirebaseGarageState;
        setGarage(data);

        // If command is back to "none", clear pending state
        if (data.command === "none") {
          setCommandPending(false);
          setCommandSentAt(0);
        }
      }
    });

    const unsubAlerts = onValue(alertsRef, (snapshot) => {
      if (snapshot.exists()) setAlerts(snapshot.val());
    });

    return () => {
      unsubGarage();
      unsubAlerts();
    };
  }, []);

  // Auto-cancel stuck commands after 15 seconds
  useEffect(() => {
    if (commandPending && commandSentAt > 0 && (now - commandSentAt > 15000)) {
      console.log("Command timed out — resetting to none");
      set(ref(db, "garage/command"), "none");
      setCommandPending(false);
      setCommandSentAt(0);
    }
  }, [now, commandPending, commandSentAt]);

  const authenticateAndRun = (action: () => void) => {
    // Force PIN entry every single time
    setAuthBottomSheet({ isOpen: true, action });
  };

  const handlePinSubmit = () => {
    const savedPin = localStorage.getItem("garage_pin");
    if (pinInput === savedPin) {
      const pendingAction = authBottomSheet.action;
      setAuthBottomSheet({ isOpen: false, action: null });
      setPinInput("");
      setAuthError("");
      if (pendingAction) pendingAction();
    } else {
      setAuthError("Authentication failed");
      setPinInput("");
      
      // Send failed auth alert to the /garage node so Firebase Rules don't block it!
      set(ref(db, "garage/authFailed"), true);

      // Write log
      const logRef = ref(db, `logs/${Date.now()}`);
      set(logRef, {
        event: "AUTH_FAILED",
        method: "APP",
        user: "WebUser",
        time: serverTimestamp(),
        details: "Failed PIN attempt"
      });
    }
  };

  const sendCommand = useCallback((cmd: "open" | "close") => {
    set(ref(db, "garage/command"), cmd);
    setCommandPending(true);
    setCommandSentAt(Date.now());

    // Write log
    const logRef = ref(db, `logs/${Date.now()}`);
    set(logRef, {
      event: cmd === "open" ? "DOOR_OPENED" : "DOOR_CLOSED",
      method: "APP",
      user: "WebUser",
      time: serverTimestamp(),
      details: `Garage ${cmd} remotely via Web App`
    });
  }, []);

  const resetCommand = () => {
    set(ref(db, "garage/command"), "none");
    setCommandPending(false);
    setCommandSentAt(0);
  };

  if (!garage) return <div className="loader">Connecting to SmartGuard...</div>;

  const isOnline = (now - garage.lastUpdated) < 30000;
  const isCommandStuck = commandPending && (now - commandSentAt > 5000);

  // Button states
  const openDisabled = garage.status === "open" || garage.status === "opening" || garage.status === "closing" || commandPending;
  const closeDisabled = garage.safetyLock || garage.presence || garage.status === "closed" || garage.status === "closing" || commandPending;

  return (
    <div className="dashboard-container">
      {/* Top Bar */}
      <header className="dash-header">
        <div className="logo-box">SG</div>
        <div className="dash-title">SmartGuard</div>
        <div style={{ flex: 1 }} />
        <div className={`status-dot ${isOnline ? "green" : "red"}`} />
        <UserCheck size={24} style={{ marginLeft: 16, cursor: "pointer" }} onClick={() => navigate("/settings")} />
      </header>

      {/* Alert Banner */}
      {alerts?.active && (
        <div className="alert-banner">
          <ShieldAlert size={20} />
          <div>
            <strong>{alerts.type.replace("_", " ").toUpperCase()}</strong>
            <p>{alerts.message}</p>
          </div>
        </div>
      )}

      {/* Garage Visual Card */}
      <div className={`garage-card ${garage.presence ? "presence-alert" : ""} ${garage.status === "open" ? "open-glow" : ""}`}>
        <div className="garage-visual">
          <div className="door-frame">
            <div className={`door-panel ${garage.status}`} style={{ transform: `translateY(-${garage.doorPosition}%)` }} />
          </div>
        </div>
        <div className={`garage-status-pill ${garage.status === "open" ? "text-success" : ""}`}>
          ● {garage.status.toUpperCase()} {garage.status === "opening" || garage.status === "closing" ? "..." : ""}
        </div>
        <div className="progress-bar-bg">
          <div className="progress-bar-fill" style={{ width: `${garage.doorPosition}%` }} />
        </div>
      </div>

      {/* Stuck command warning + reset */}
      {isCommandStuck && (
        <div className="stuck-warning">
          <span>⚠ Command pending — ESP8266 may be offline</span>
          <button onClick={resetCommand} className="reset-btn">
            <RotateCcw size={14} /> Cancel
          </button>
        </div>
      )}

      {/* Open / Close Controls */}
      <div className="controls-row">
        <button
          className="control-btn open"
          disabled={openDisabled}
          onClick={() => authenticateAndRun(() => sendCommand("open"))}
        >
          <Unlock size={20} />
          {commandPending && garage.command === "open" ? "SENDING..." : "OPEN"}
        </button>

        <button
          className="control-btn close"
          disabled={closeDisabled}
          onClick={() => {
            if (window.confirm("Ensure no one is inside before closing!")) {
              authenticateAndRun(() => sendCommand("close"));
            }
          }}
        >
          <Lock size={20} />
          {garage.safetyLock ? "LOCKED" : commandPending && garage.command === "close" ? "SENDING..." : "CLOSE"}
        </button>
      </div>

      {/* Status Grid */}
      <div className="status-grid">
        <div className="status-card">
          <div className="status-header">
            <Activity size={16} /> Presence
          </div>
          <div className={`status-value ${garage.presence ? "text-danger" : "text-success"}`}>
            {garage.presence ? "Detected" : "Clear"}
          </div>
        </div>

        <div className="status-card">
          <div className="status-header">
            <AlertTriangle size={16} /> Safety Lock
          </div>
          <div className={`status-value ${garage.safetyLock ? "text-warning" : "text-secondary"}`}>
            {garage.safetyLock ? "Active" : "Inactive"}
          </div>
        </div>

        <div className="status-card">
          <div className="status-header">
            <Wifi size={16} /> ESP Status
          </div>
          <div className={`status-value ${isOnline ? "text-success" : "text-danger"}`}>
            {isOnline ? "Online" : "Offline"}
          </div>
        </div>

        <div className="status-card">
          <div className="status-header">
            <Clock size={16} /> Last Event
          </div>
          <div className="status-value text-white text-sm">
            {garage.lastUpdated ? formatDistanceToNow(garage.lastUpdated) + " ago" : "Never"}
          </div>
        </div>
      </div>

      {/* Auth Bottom Sheet */}
      {authBottomSheet.isOpen && (
        <div className="auth-modal-overlay">
          <div className="auth-modal">
            <h3>Authentication Required</h3>
            <p>Enter PIN to control garage</p>
            {authError && <p className="text-danger error-text">{authError}</p>}
            <input
              type="password"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handlePinSubmit(); }}
              className="pin-input"
              placeholder="••••"
              autoFocus
            />
            <div className="auth-actions">
              <button onClick={() => { setAuthBottomSheet({ isOpen: false, action: null }); setPinInput(""); setAuthError(""); }} className="btn-cancel">Cancel</button>
              <button onClick={handlePinSubmit} className="btn-confirm">Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
