import { useEffect, useState } from "react";
import { ref, onValue, limitToLast, query } from "firebase/database";
import { db } from "../firebase";
import { Unlock, Lock, AlertTriangle, XCircle, Nfc, Fingerprint } from "lucide-react";
import "./Logs.css";

interface LogEntry {
  id: string;
  event: string;
  method: string;
  time: number;
  user: string;
  details: string;
}

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState("All");

  useEffect(() => {
    // We would use limitToLast(50) and orderByChild but Firebase real-time handles it if indexed.
    // For simplicity, we fetch all (or last 50) and sort client side.
    const logsRef = query(ref(db, "logs"), limitToLast(50));
    const unsub = onValue(logsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const parsed: LogEntry[] = Object.keys(data).map((key) => ({
          id: key,
          ...data[key],
          // Support both timestamp format and serverTimestamp
          time: data[key].time || parseInt(key) 
        }));
        parsed.sort((a, b) => b.time - a.time);
        setLogs(parsed);
      } else {
        setLogs([]);
      }
    });
    return () => unsub();
  }, []);

  const getLogStyle = (event: string) => {
    switch (event) {
      case "DOOR_OPENED": return { bg: "var(--successTint)", color: "var(--success)", icon: <Unlock size={20} /> };
      case "DOOR_CLOSED": return { bg: "var(--navBg)", color: "var(--textPrimary)", icon: <Lock size={20} /> };
      case "INTRUSION": return { bg: "var(--dangerTint)", color: "var(--danger)", icon: <AlertTriangle size={20} /> };
      case "UNAUTHORIZED_RFID": return { bg: "var(--dangerTint)", color: "var(--danger)", icon: <XCircle size={20} /> };
      case "SAFETY_LOCK": return { bg: "var(--warningTint)", color: "var(--warning)", icon: <Lock size={20} /> };
      case "AUTH_FAILED": return { bg: "var(--dangerTint)", color: "var(--danger)", icon: <Fingerprint size={20} /> };
      case "RFID_SCAN": return { bg: "var(--navBg)", color: "var(--textPrimary)", icon: <Nfc size={20} /> };
      default: return { bg: "var(--surface)", color: "var(--textPrimary)", icon: <List size={20} /> };
    }
  };

  const filteredLogs = logs.filter((log) => {
    if (filter === "All") return true;
    if (filter === "Door") return log.event.includes("DOOR");
    if (filter === "Security") return log.event === "INTRUSION" || log.event === "SAFETY_LOCK" || log.event === "AUTH_FAILED";
    if (filter === "RFID") return log.event.includes("RFID");
    return true;
  });

  return (
    <div className="logs-container">
      <h2 className="screen-title">Activity Logs</h2>
      
      <div className="filter-chips">
        {["All", "Door", "Security", "RFID"].map((f) => (
          <button 
            key={f} 
            className={`filter-chip ${filter === f ? "active" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="logs-list">
        {filteredLogs.map((log) => {
          const style = getLogStyle(log.event);
          const date = new Date(log.time);
          return (
            <div key={log.id} className="log-item">
              <div className="log-icon-box" style={{ background: style.bg, color: style.color }}>
                {style.icon}
              </div>
              <div className="log-content">
                <div className="log-title" style={{ color: style.color }}>{log.event.replace("_", " ")}</div>
                <div className="log-subtitle">via {log.method}</div>
              </div>
              <div className="log-time">
                {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          );
        })}
        {filteredLogs.length === 0 && <p className="empty-state">No logs found.</p>}
      </div>
    </div>
  );
}

// Needed to fallback the List icon if event is unknown
import { List } from "lucide-react";
