import React, { createContext, useContext, useEffect, useRef, useState } from "react";

export interface MachineState {
  id: string;
  machine_name?: string;
  risk: number;
  failure_percentage: number;
  status: string;
  email_sent: boolean;
  updated_at: string;
  failure_probability?: number;
  history?: { time: string; failure_percentage: number }[];

  // Rich telemetry fields from WebSocket payload
  rotational_speed?: number;
  torque?: number;
  tool_wear?: number;
  temp_diff?: number;
  product?: string;
  Type?: string;
  Products_Per_Min?: number;
  expected_production?: number;
  Production_Loss?: number;
  Torque_Per_Product?: number;
  Wear_Per_Product?: number;
  calculated_power?: number;
  strain_to_limit_ratio?: number;
  overstrain_factor?: number;
  edge_computed_ppm?: number;
  edge_computed_rul_min?: number;
  edge_timestamp?: string;
  log_index?: number;
}

export interface HealthStats {
  status: string;
  machines_tracked: number;
  queue_size: number;
}

interface WebSocketContextType {
  machines: Record<string, MachineState>;
  health: HealthStats | null;
  connectionStatus: "connecting" | "connected" | "disconnected";
  sendAction: (action: string, payload?: any) => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [machines, setMachines] = useState<Record<string, MachineState>>({});
  const [health, setHealth] = useState<HealthStats | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("disconnected");
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<any>(null);

  const connect = () => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    setConnectionStatus("connecting");
    // Connect to backend WS
    const ws = new WebSocket("ws://localhost:8000/ws");
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionStatus("connected");
      // Request initial status just in case
      ws.send(JSON.stringify({ action: "get_machines" }));
      ws.send(JSON.stringify({ action: "get_health" }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const { event: evType, data, machines: welcomeMachines, health: welcomeHealth, machine_id } = message;

        if (evType === "welcome") {
          if (welcomeMachines) {
            const initialMachines: Record<string, MachineState> = {};
            welcomeMachines.forEach((m: any) => {
              const fp = m.failure_percentage ?? (m.risk !== undefined ? m.risk * 100 : 0);
              initialMachines[m.id] = {
                ...m,
                failure_percentage: fp,
                history: [{ time: new Date().toLocaleTimeString(), failure_percentage: fp }],
              };
            });
            setMachines(initialMachines);
          }
          if (welcomeHealth) {
            setHealth(welcomeHealth);
          }
        } else if (evType === "machines") {
          const updated: Record<string, MachineState> = {};
          Object.keys(data).forEach((id) => {
            const m = data[id];
            const fp = m.failure_percentage ?? (m.risk !== undefined ? m.risk * 100 : 0);
            updated[id] = {
              ...m,
              failure_percentage: fp,
              history: [{ time: new Date().toLocaleTimeString(), failure_percentage: fp }],
            };
          });
          setMachines(updated);
        } else if (evType === "machine_update") {
          setMachines((prev) => {
            const existing = prev[machine_id];
            const time = new Date().toLocaleTimeString();
            const fp = data.failure_percentage ?? (data.risk !== undefined ? data.risk * 100 : 0);
            const newHistory = existing?.history
              ? [...existing.history, { time, failure_percentage: fp }].slice(-20)
              : [{ time, failure_percentage: fp }];
            
            return {
              ...prev,
              [machine_id]: {
                ...data,
                failure_percentage: fp,
                history: newHistory,
              },
            };
          });
        } else if (evType === "health") {
          setHealth(data);
        }
      } catch (err) {
        console.error("Error parsing WebSocket message:", err);
      }
    };

    ws.onclose = () => {
      setConnectionStatus("disconnected");
      // Reconnect after 3 seconds
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = setTimeout(() => {
        connect();
      }, 3000);
    };

    ws.onerror = (err) => {
      console.error("WebSocket error:", err);
      ws.close();
    };
  };

  useEffect(() => {
    connect();
    // Poll health stats every 5 seconds
    const interval = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: "get_health" }));
      }
    }, 5000);

    return () => {
      clearInterval(interval);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const sendAction = (action: string, payload: any = {}) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action, ...payload }));
    }
  };

  return (
    <WebSocketContext.Provider value={{ machines, health, connectionStatus, sendAction }}>
      {children}
    </WebSocketContext.Provider>
  );
};

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (context === undefined) {
    throw new Error("useWebSocket must be used within a WebSocketProvider");
  }
  return context;
};
