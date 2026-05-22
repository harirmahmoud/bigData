import { useEffect, useRef, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";

type HealthEvent = {
  status?: string;
  machines_tracked?: number;
  queue_size?: number;
};

export default function RealtimeWebSocketChart() {
  const [categories, setCategories] = useState<string[]>([]);
  const [seriesData, setSeriesData] = useState<number[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const maxPoints = 20;

  useEffect(() => {
    const ws = new WebSocket("ws://localhost:8000/ws");
    wsRef.current = ws;

    const sendGetHealth = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: "get_health" }));
      }
    };

    ws.addEventListener("open", () => {
      // ask for initial machines/health
      sendGetHealth();
      // poll health every 5 seconds
      const interval = setInterval(sendGetHealth, 5000);
      (ws as any)._pollInterval = interval;
    });

    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        const event = msg.event;
        if (event === "welcome" || event === "health") {
          const health: HealthEvent = event === "welcome" ? msg.health : msg.data;
          const val = typeof health.queue_size === "number" ? health.queue_size : 0;
          const time = new Date().toLocaleTimeString();

          setSeriesData((prev) => {
            const next = [...prev, val].slice(-maxPoints);
            return next;
          });

          setCategories((prev) => {
            const next = [...prev, time].slice(-maxPoints);
            return next;
          });
        }
      } catch (e) {
        // ignore parse errors
      }
    });

    ws.addEventListener("close", () => {
      const interval = (ws as any)._pollInterval;
      if (interval) clearInterval(interval);
    });

    return () => {
      if (wsRef.current) {
        try {
          const interval = (wsRef.current as any)._pollInterval;
          if (interval) clearInterval(interval);
          wsRef.current.close();
        } catch (e) {
          // noop
        }
      }
    };
  }, []);

  const options: ApexOptions = {
    chart: {
      id: "realtime-websocket",
      animations: {
        enabled: true,
        easing: "linear",
        dynamicAnimation: { speed: 300 },
      } as any,
      toolbar: { show: false },
    },
    stroke: { curve: "smooth" },
    xaxis: {
      type: "category",
      categories,
      labels: { rotate: -45 },
    },
    yaxis: {
      title: { text: "Queue Size" },
    },
    dataLabels: { enabled: false },
    tooltip: { enabled: true },
  };

  const series = [
    {
      name: "Queue Size",
      data: seriesData,
    },
  ];

  return (
    <div className="card">
      <div className="p-4">
        <h3 className="text-lg font-medium mb-2">Realtime Queue Size</h3>
        <div id="realtimeChart">
          <Chart options={options} series={series} type="line" height={280} />
        </div>
      </div>
    </div>
  );
}
