export default function Settings() {
  const clearPin = () => {
    localStorage.removeItem("garage_pin");
    window.location.href = "/pin-setup";
  };

  return (
    <div style={{ padding: "20px" }}>
      <h2 style={{ marginBottom: "20px" }}>Settings</h2>
      
      <div 
        style={{
          background: "var(--surface)",
          border: "1px solid var(--cardBorder)",
          borderRadius: "12px",
          padding: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}
      >
        <div>
          <h3 style={{ fontSize: "16px", marginBottom: "4px" }}>Change PIN</h3>
          <p style={{ color: "var(--textSecondary)", fontSize: "14px" }}>Reset your 4-digit security PIN</p>
        </div>
        <button 
          onClick={clearPin}
          style={{
            background: "var(--accent)",
            color: "#000",
            padding: "8px 16px",
            borderRadius: "6px",
            fontWeight: "bold"
          }}
        >
          Reset
        </button>
      </div>

      <div style={{ marginTop: "40px", textAlign: "center", color: "var(--textMuted)", fontSize: "12px" }}>
        SmartGuard Web v1.0
      </div>
    </div>
  );
}
