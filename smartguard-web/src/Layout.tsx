import { Outlet, NavLink, useLocation } from "react-router-dom";
import { Home, BarChart2, List, Users } from "lucide-react";
import "./Layout.css";

export default function Layout() {
  const location = useLocation();
  // Hide bottom nav on pin setup screen
  const isPinSetup = location.pathname === "/pin-setup";

  return (
    <>
      <div className="main-content">
        <Outlet />
      </div>

      {!isPinSetup && (
        <nav className="bottom-nav">
          <NavLink to="/" className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}>
            <Home size={24} />
            <span>Home</span>
          </NavLink>
          
          <NavLink to="/rssi" className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}>
            <BarChart2 size={24} />
            <span>RF Graph</span>
          </NavLink>

          <NavLink to="/logs" className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}>
            <List size={24} />
            <span>Logs</span>
          </NavLink>

          <NavLink to="/access" className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}>
            <Users size={24} />
            <span>Access</span>
          </NavLink>
        </nav>
      )}
    </>
  );
}
