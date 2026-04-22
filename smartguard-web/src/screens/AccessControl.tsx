import { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "../firebase";
import { Search, MoreVertical, Plus } from "lucide-react";
import "./AccessControl.css";

interface GarageUser {
  id: string;
  name: string;
  role: "OWNER" | "MEMBER";
  rfid: string;
}

export default function AccessControl() {
  const [users, setUsers] = useState<GarageUser[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const unsub = onValue(ref(db, "users"), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const parsed: GarageUser[] = Object.keys(data).map(k => ({
          id: k,
          ...data[k]
        }));
        setUsers(parsed);
      } else {
        setUsers([]);
      }
    });
    return () => unsub();
  }, []);

  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(search.toLowerCase()) || 
    u.rfid.toLowerCase().includes(search.toLowerCase())
  );

  const getInitials = (name: string) => {
    const parts = name.split(" ");
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <div className="access-container">
      <h2 className="screen-title">Access Control</h2>

      <div className="search-bar">
        <Search size={20} color="var(--textMuted)" />
        <input 
          type="text" 
          placeholder="Search by name or RFID..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="users-list">
        {filteredUsers.map(user => (
          <div key={user.id} className="user-card">
            <div className={`avatar ${user.role === "OWNER" ? "owner" : "member"}`}>
              {getInitials(user.name)}
            </div>
            
            <div className="user-info">
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span className="user-name">{user.name}</span>
                <span className={`role-badge ${user.role === "OWNER" ? "owner-badge" : "member-badge"}`}>
                  {user.role}
                </span>
              </div>
              <div className="user-rfid">RFID: {user.rfid || "None"}</div>
            </div>

            <button className="more-btn">
              <MoreVertical size={20} />
            </button>
          </div>
        ))}
      </div>

      <button className="fab">
        <Plus size={24} color="#000" />
      </button>
    </div>
  );
}
