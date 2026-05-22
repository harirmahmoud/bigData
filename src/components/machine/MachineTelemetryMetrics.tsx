import { useWebSocket } from "../../context/WebSocketContext";
import {
  ActivityIcon,
  AlertTriangleIcon,
  ServerIcon,
  CpuIcon
} from "./MachineIcons";

export default function MachineTelemetryMetrics() {
  const { machines, health } = useWebSocket();

  const machineList = Object.values(machines);
  const totalMachines = machineList.length;

  const failuresCount = machineList.filter((m) => {
    const fp = m.failure_percentage ?? (m.risk !== undefined ? m.risk * 100 : 0);
    return m.status === "FAILURE" || fp > 80;
  }).length;

  const avgRisk =
    totalMachines > 0
      ? machineList.reduce((acc, m) => {
          const val = m.failure_percentage ?? (m.risk !== undefined ? m.risk * 100 : 0);
          return acc + (isNaN(val) ? 0 : val);
        }, 0) / totalMachines
      : 0;

  const queueSize = health?.queue_size ?? 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 md:gap-6">
      {/* Total Tracked Machines */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6 shadow-sm hover:shadow-md transition-all duration-300">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 rounded-xl">
            <CpuIcon className="size-6 animate-pulse" />
          </div>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-0.5 rounded-full">
            Active
          </span>
        </div>
        <div className="mt-5">
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Tracked Machines
          </span>
          <h4 className="mt-2 font-bold text-gray-900 text-2xl dark:text-white">
            {totalMachines}
          </h4>
        </div>
      </div>

      {/* Critical Alerts / Failures */}
      <div
        className={`rounded-2xl border p-5 md:p-6 shadow-sm transition-all duration-300 ${
          failuresCount > 0
            ? "border-red-300 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/10 animate-pulse"
            : "border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03] hover:shadow-md"
        }`}
      >
        <div className="flex items-center justify-between">
          <div
            className={`flex items-center justify-center w-12 h-12 rounded-xl ${
              failuresCount > 0
                ? "bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400"
                : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
            }`}
          >
            <AlertTriangleIcon className={`size-6 ${failuresCount > 0 ? "animate-bounce" : ""}`} />
          </div>
          {failuresCount > 0 && (
            <span className="text-[10px] font-bold text-red-600 bg-red-100 dark:bg-red-950 dark:text-red-400 px-2.5 py-0.5 rounded-full uppercase tracking-wider animate-pulse">
              Danger
            </span>
          )}
        </div>
        <div className="mt-5">
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Critical Failures
          </span>
          <h4
            className={`mt-2 font-bold text-2xl ${
              failuresCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"
            }`}
          >
            {failuresCount}
          </h4>
        </div>
      </div>

      {/* System Avg Risk */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6 shadow-sm hover:shadow-md transition-all duration-300">
        <div className="flex items-center justify-between">
          <div
            className={`flex items-center justify-center w-12 h-12 rounded-xl ${
              avgRisk > 50
                ? "bg-red-50 text-red-500 dark:bg-red-950/20 dark:text-red-400"
                : avgRisk > 25
                ? "bg-amber-50 text-amber-500 dark:bg-amber-950/20 dark:text-amber-400"
                : "bg-emerald-50 text-emerald-500 dark:bg-emerald-950/20 dark:text-emerald-400"
            }`}
          >
            <ActivityIcon className="size-6" />
          </div>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
              avgRisk > 50
                ? "text-red-600 bg-red-50 dark:bg-red-950/20 dark:text-red-400"
                : avgRisk > 25
                ? "text-amber-600 bg-amber-50 dark:bg-amber-950/20 dark:text-amber-400"
                : "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400"
            }`}
          >
            {avgRisk > 50 ? "High Risk" : avgRisk > 25 ? "Warning" : "Optimal"}
          </span>
        </div>
        <div className="mt-5">
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Avg Failure Probability
          </span>
          <h4 className="mt-2 font-bold text-gray-900 text-2xl dark:text-white">
            {avgRisk.toFixed(1)}%
          </h4>
        </div>
      </div>

      {/* MQTT Ingestion Queue Size */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6 shadow-sm hover:shadow-md transition-all duration-300">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 rounded-xl">
            <ServerIcon className="size-6" />
          </div>
          <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/20 px-2 py-0.5 rounded-full">
            Realtime
          </span>
        </div>
        <div className="mt-5">
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Ingestion Queue Load
          </span>
          <h4 className="mt-2 font-bold text-gray-900 text-2xl dark:text-white">
            {queueSize} <span className="text-xs text-gray-400 font-normal">msgs</span>
          </h4>
        </div>
      </div>
    </div>
  );
}
