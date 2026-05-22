import { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { useWebSocket } from "../../context/WebSocketContext";

export default function MachineRealtimeCharts() {
  const { machines, health } = useWebSocket();
  const [queueHistory, setQueueHistory] = useState<number[]>([]);
  const [queueTimes, setQueueTimes] = useState<string[]>([]);
  const [selectedMachine, setSelectedMachine] = useState<string>("all");
  const maxQueuePoints = 20;

  // Track Ingestion Queue History
  useEffect(() => {
    if (health) {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setQueueHistory((prev) => [...prev, health.queue_size].slice(-maxQueuePoints));
      setQueueTimes((prev) => [...prev, time].slice(-maxQueuePoints));
    }
  }, [health]);

  const machineList = Object.values(machines);

  // Extract all timestamps across all machines to align categories
  const allTimepoints = Array.from(
    new Set(
      machineList.flatMap((m) => m.history?.map((h) => h.time) || [])
    )
  ).sort().slice(-20);

  // Filter machine list based on selected machine
  const filteredMachines = selectedMachine === "all"
    ? machineList
    : machineList.filter((m) => m.id === selectedMachine);

  // Prepare series data for each machine
  const machineSeries = filteredMachines.map((m) => {
    // Map existing history to the aligned timepoints
    const data = allTimepoints.map((t) => {
      const histPoint = m.history?.find((h) => h.time === t);
      const fp = histPoint ? (histPoint.failure_percentage ?? 0) : null;
      return fp !== null ? Math.round(fp) : null;
    });

    return {
      name: m.id,
      data: data,
    };
  });

  const predictionChartOptions: ApexOptions = {
    chart: {
      id: "machine-realtime-predictions",
      type: "line",
      fontFamily: "Outfit, sans-serif",
      animations: {
        enabled: true,
        easing: "linear",
        dynamicAnimation: { speed: 350 },
      } as any,
      toolbar: { show: false },
    },
    stroke: {
      curve: "smooth",
      width: 3,
    },
    xaxis: {
      categories: allTimepoints,
      title: { text: "Time" },
      labels: {
        rotate: -30,
        style: { fontSize: "10px" },
      },
    },
    yaxis: {
      min: 0,
      max: 100,
      title: { text: "Failure Probability (%)" },
      labels: {
        formatter: (val) => `${val}%`,
      },
    },
    colors: ["#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#8B5CF6"],
    grid: {
      borderColor: "rgba(120, 120, 120, 0.1)",
    },
    tooltip: {
      theme: "dark",
      shared: true,
      intersect: false,
    },
    markers: {
      size: 4,
      hover: { size: 6 },
    },
    legend: {
      position: "top",
      horizontalAlign: "left",
      fontFamily: "Outfit",
    },
  };

  const queueChartOptions: ApexOptions = {
    chart: {
      id: "pipeline-queue-load",
      type: "area",
      fontFamily: "Outfit, sans-serif",
      animations: {
        enabled: true,
        easing: "smooth",
        dynamicAnimation: { speed: 300 },
      } as any,
      toolbar: { show: false },
    },
    stroke: {
      curve: "smooth",
      width: 2,
    },
    fill: {
      type: "gradient",
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.45,
        opacityTo: 0.05,
        stops: [0, 100],
      },
    },
    xaxis: {
      categories: queueTimes,
      labels: {
        show: false,
      },
    },
    yaxis: {
      title: { text: "Buffered Telemetry" },
      min: 0,
    },
    colors: ["#8B5CF6"],
    grid: {
      borderColor: "rgba(120, 120, 120, 0.1)",
    },
    tooltip: {
      theme: "dark",
      x: { show: true },
    },
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Real-time Failure Predictions Chart */}
      <div className="lg:col-span-2 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Predictive Failure Probability Trend
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Live anomaly detection scores computed by machine learning ensemble
              </p>
            </div>
            {/* TailAdmin style Filter Dropdown */}
            <div className="relative">
              <select
                value={selectedMachine}
                onChange={(e) => setSelectedMachine(e.target.value)}
                className="pl-3 pr-8 py-1.5 text-xs font-semibold text-gray-500 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 dark:text-gray-400 appearance-none cursor-pointer"
                style={{
                  backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' class='feather feather-chevron-down'><polyline points='6 9 10 13 14 9'></polyline></svg>")`,
                  backgroundPosition: 'right 8px center',
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: '14px'
                }}
              >
                <option value="all">All Machines</option>
                {machineList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="h-[320px]">
            {machineList.length === 0 || allTimepoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 text-xs">
                Waiting for live machine telemetry stream...
              </div>
            ) : (
              <Chart
                options={predictionChartOptions}
                series={machineSeries}
                type="line"
                height="100%"
              />
            )}
          </div>
        </div>
      </div>

      {/* Ingestion Ingest Pipeline Load */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Ingestion Pipeline
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              MQTT Ingestion buffer queue size
            </p>
          </div>
          <div className="h-[210px] flex flex-col justify-between">
            <div className="h-44">
              {queueHistory.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-400 text-xs">
                  Listening to pipeline...
                </div>
              ) : (
                <Chart
                  options={queueChartOptions}
                  series={[{ name: "Queue Size", data: queueHistory }]}
                  type="area"
                  height="100%"
                />
              )}
            </div>
          </div>
        </div>

        {/* Diagnostic Info */}
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800/60 grid grid-cols-2 gap-4 text-left">
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-semibold">Buffer State</p>
            <p className="text-sm font-bold text-gray-800 dark:text-white">
              {health?.queue_size === 0 ? "Empty (Optimal)" : `${health?.queue_size} Queued`}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-semibold">ML Pipeline</p>
            <p className="text-sm font-bold text-gray-800 dark:text-white">
              Active Workers (4)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
