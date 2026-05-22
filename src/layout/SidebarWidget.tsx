import { useEffect, useState } from "react";
import { useWebSocket } from "../context/WebSocketContext";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";

export default function SidebarWidget() {
  const { machines, connectionStatus } = useWebSocket();
  const [avgRiskHistory, setAvgRiskHistory] = useState<number[]>([]);
  const maxPoints = 15;

  const machineList = Object.values(machines);
  
  const avgRisk =
    machineList.length > 0
      ? machineList.reduce((acc, m) => {
          const val = m.failure_percentage ?? (m.risk !== undefined ? m.risk * 100 : 0);
          return acc + (isNaN(val) ? 0 : val);
        }, 0) / machineList.length
      : 0;

  // Track the history of average risk for the sparkline chart
  useEffect(() => {
    const val = isNaN(avgRisk) ? 0 : Math.round(avgRisk);
    setAvgRiskHistory((prev) => [...prev, val].slice(-maxPoints));
  }, [avgRisk]);

  const sparklineOptions: ApexOptions = {
    chart: {
      id: "avg-risk-sparkline",
      sparkline: { enabled: true },
      fontFamily: "Outfit, sans-serif",
      animations: {
        enabled: true,
        easing: "smooth",
        dynamicAnimation: { speed: 500 },
      } as any,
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
    colors: [avgRisk > 50 ? "#EF4444" : avgRisk > 25 ? "#F59E0B" : "#10B981"],
    tooltip: {
      enabled: true,
      fixed: { enabled: false },
      x: { show: false },
      y: {
        title: {
          formatter: () => "Avg Risk: ",
        },
      },
      marker: { show: false },
    },
  };

  const sparklineSeries = [
    {
      name: "Average Risk",
      data: avgRiskHistory,
    },
  ];

  return (
    <div className="mx-auto mb-10 w-full max-w-60 rounded-2xl border border-gray-100 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-white/[0.02] transition-all duration-300">
      {/* Header and Connection Status */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-xs text-gray-400 uppercase tracking-wider dark:text-gray-400">
          Factory Telemetry
        </h3>
        <div className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              connectionStatus === "connected"
                ? "bg-green-500 animate-pulse"
                : connectionStatus === "connecting"
                ? "bg-amber-500 animate-pulse"
                : "bg-red-500"
            }`}
          />
          <span className="text-[10px] font-medium text-gray-400 capitalize">
            {connectionStatus}
          </span>
        </div>
      </div>

      {/* Sparkline Graph */}
      <div className="mb-4 bg-white dark:bg-gray-900/40 rounded-xl p-3 border border-gray-100/60 dark:border-gray-800/40">
        <div className="flex justify-between items-start mb-2">
          <div>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">System Avg Risk</p>
            <h4 className="text-xl font-bold text-gray-800 dark:text-white">
              {avgRisk.toFixed(1)}%
            </h4>
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              avgRisk > 50
                ? "bg-red-50 text-red-600 dark:bg-red-950/20 dark:text-red-400"
                : avgRisk > 25
                ? "bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-400"
                : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400"
            }`}
          >
            {avgRisk > 50 ? "Critical" : avgRisk > 25 ? "Warning" : "Stable"}
          </span>
        </div>
        <div className="h-10">
          {avgRiskHistory.length > 0 && (
            <Chart
              options={sparklineOptions}
              series={sparklineSeries}
              type="area"
              height="100%"
              width="100%"
            />
          )}
        </div>
      </div>

      {/* Machine Telemetry List */}
      <div className="space-y-3 max-h-48 overflow-y-auto pr-1 no-scrollbar">
        {machineList.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4">Waiting for telemetry...</p>
        ) : (
          machineList.map((machine) => {
            const fp = machine.failure_percentage ?? (machine.risk !== undefined ? machine.risk * 100 : 0);
            const isCritical = fp > 80 || machine.status === "FAILURE";
            const isWarning = fp > 40 && !isCritical;
            const progressColor = isCritical
              ? "bg-red-500"
              : isWarning
              ? "bg-amber-500"
              : "bg-emerald-500";

            return (
              <div
                key={machine.id}
                className={`text-left rounded-lg p-2 transition-all ${
                  isCritical
                    ? "bg-red-50/50 dark:bg-red-950/10 border border-red-100/50 dark:border-red-950/20 animate-pulse"
                    : "bg-white dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800/20 hover:border-gray-200 dark:hover:border-gray-800"
                }`}
              >
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                    {machine.id}
                    {isCritical && (
                      <span className="flex h-1.5 w-1.5 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500"></span>
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      isCritical
                        ? "text-red-500"
                        : isWarning
                        ? "text-amber-500"
                        : "text-emerald-500"
                    }`}
                  >
                    {fp.toFixed(1)}%
                  </span>
                </div>
                {/* Progress bar */}
                <div className="w-full bg-gray-100 dark:bg-gray-800 h-1 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
                    style={{ width: `${Math.min(fp, 100)}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
