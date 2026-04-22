export interface FirebaseGarageState {
  status: "open" | "closed" | "opening" | "closing";
  presence: boolean;
  safetyLock: boolean;
  command: "none" | "open" | "close";
  doorPosition: number;
  lastUpdated: number;
}

export interface FirebaseAlertsState {
  active: boolean;
  type: "none" | "intrusion" | "safety_lock" | "unauthorized_rfid";
  message: string;
  timestamp: number;
}
