import { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { LineChart, Line, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import "./RssiGraph.css";

interface RssiPoint {
  time: number;
  value: number;
}

export default function RssiGraph() {
  const [activeFilter, setActiveFilter] = useState("All");
  
  // Rolling buffers per node
  const [node1Data, setNode1Data] = useState<RssiPoint[]>([]);
  const [node2Data, setNode2Data] = useState<RssiPoint[]>([]);
  const [node3Data, setNode3Data] = useState<RssiPoint[]>([]);
  
  // Variances
  const [var1, setVar1] = useState(0);
  const [var2, setVar2] = useState(0);
  const [var3, setVar3] = useState(0);

  const bufferLimit = 50;
  
  // Ref to hold the merged data so we can memoize and draw correctly
  const updateBuffer = (setBuffer: React.Dispatch<React.SetStateAction<RssiPoint[]>>, value: number) => {
    setBuffer(prev => {
      const copy = [...prev, { time: Date.now(), value }];
      if (copy.length > bufferLimit) return copy.slice(copy.length - bufferLimit);
      return copy;
    });
  };

  useEffect(() => {
    const unsub1 = onValue(ref(db, "rssi/node1"), (snap) => {
      const data = snap.val();
      if (data) {
        updateBuffer(setNode1Data, data.value);
        setVar1(data.variance || 0);
      }
    });

    const unsub2 = onValue(ref(db, "rssi/node2"), (snap) => {
      const data = snap.val();
      if (data) {
        updateBuffer(setNode2Data, data.value);
        setVar2(data.variance || 0);
      }
    });

    const unsub3 = onValue(ref(db, "rssi/node3"), (snap) => {
      const data = snap.val();
      if (data) {
        updateBuffer(setNode3Data, data.value);
        setVar3(data.variance || 0);
      }
    });

    return () => { unsub1(); unsub2(); unsub3(); };
  }, []);

  // Prepare recharts data format
  // Recharts prefers one array of objects to draw multiple lines on the same x-axis properly
  // Because nodes update independently, we just zip the last points or simply we use separate lists.
  // Actually, we can use an integrated index as X axis.
  const chartData = [];
  for (let i = 0; i < bufferLimit; i++) {
    chartData.push({
      index: i,
      node1: node1Data[i] ? node1Data[i].value : null,
      node2: node2Data[i] ? node2Data[i].value : null,
      node3: node3Data[i] ? node3Data[i].value : null,
    });
  }

  const latestVal = (arr: RssiPoint[]) => arr.length > 0 ? arr[arr.length - 1].value : 0;

  return (
    <div className="rssi-container">
      <div className="filter-chips">
        {["All", "Node 1", "Node 2", "Node 3"].map(f => (
          <button 
            key={f} 
            className={`rssi-chip ${activeFilter === f ? "active" : ""}`}
            onClick={() => setActiveFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="current-values-row">
        <div className="val-card n1">
          <div className="val-label">NODE 1</div>
          <div className="val-digit" style={{ color: "var(--accent)" }}>{latestVal(node1Data)}</div>
        </div>
        <div className="val-card n2">
          <div className="val-label">NODE 2</div>
          <div className="val-digit" style={{ color: "var(--node2Color)" }}>{latestVal(node2Data)}</div>
        </div>
        <div className="val-card n3">
          <div className="val-label">NODE 3</div>
          <div className="val-digit" style={{ color: "var(--node3Color)" }}>{latestVal(node3Data)}</div>
        </div>
      </div>

      <div className="chart-box">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <YAxis domain={[-100, -40]} hide />
            <Tooltip 
              contentStyle={{ background: "#1A1A1A", border: "none", borderRadius: "8px" }} 
              itemStyle={{ fontWeight: "bold" }}
            />
            { (activeFilter === "All" || activeFilter === "Node 1") && 
              <Line type="monotone" dataKey="node1" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive={false} />
            }
            { (activeFilter === "All" || activeFilter === "Node 2") && 
              <Line type="monotone" dataKey="node2" stroke="var(--node2Color)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            }
            { (activeFilter === "All" || activeFilter === "Node 3") && 
              <Line type="monotone" dataKey="node3" stroke="var(--node3Color)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            }
          </LineChart>
        </ResponsiveContainer>
      </div>

      <h3 className="section-title">Variance Analysis</h3>

      <div className="variance-grid">
        {[
          { id: "NODE 1", var: var1 },
          { id: "NODE 2", var: var2 },
          { id: "NODE 3", var: var3 }
        ].map((n) => {
          const isActive = n.var > 5.0;
          return (
            <div key={n.id} className={`variance-card ${isActive ? "active-alert" : ""}`}>
              <div style={{ fontSize: "14px", color: "var(--textSecondary)", marginBottom: "4px" }}>{n.id}</div>
              <div style={{ fontSize: "18px", fontWeight: "bold", color: isActive ? "var(--danger)" : "#FFF" }}>
                {n.var.toFixed(1)}
              </div>
              {isActive && <div className="variance-badge">⚠ Active</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
