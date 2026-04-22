import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './Layout';
import PinSetup from './screens/PinSetup';
import Dashboard from './screens/Dashboard';
import RssiGraph from './screens/RssiGraph';
import Logs from './screens/Logs';
import AccessControl from './screens/AccessControl';
import Settings from './screens/Settings';

// A simple Auth Guard component
function RequirePin({ children }: { children: React.ReactNode }) {
  const pin = localStorage.getItem('garage_pin');
  if (!pin) {
    return <Navigate to="/pin-setup" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/pin-setup" element={<PinSetup />} />
        
        <Route element={<RequirePin><Layout /></RequirePin>}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/rssi" element={<RssiGraph />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/access" element={<AccessControl />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
