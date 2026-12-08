export type HealthStatus = {
  status: "ok" | "degraded";
  timestamp: string;
  mongodb?: "connected" | "disconnected";
};

export type AuthPayload = {
  email: string;
  password: string;
};
