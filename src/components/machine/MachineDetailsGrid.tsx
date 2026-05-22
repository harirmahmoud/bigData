import { useState } from "react";
import { useWebSocket } from "../../context/WebSocketContext";

export default function MachineDetailsGrid() {
  const { machines } = useWebSocket();
  const [triggeringEmail, setTriggeringEmail] = useState<string | null>(null);

  const machineList = Object.values(machines);

  const handleTriggerEmail = async (machineId: string) => {
    try {
      setTriggeringEmail(machineId);
      const res = await fetch("http://localhost:8000/trigger-email");
      if (res.ok) {
        alert(`Successfully triggered test failure alert email to chief engineer!`);
      } else {
        alert("Failed to send email alert.");
      }
    } catch (err) {
      console.error(err);
      alert("Error contacting API server.");
    } finally {
      setTriggeringEmail(null);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03] shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">
            Active Machine Nodes & Predictions
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Real-time status tracking and email alert dispatcher
          </p>
        </div>
        <button
          onClick={() => handleTriggerEmail("System_Manual_Trigger")}
          disabled={!!triggeringEmail}
          className="px-4 py-2 text-xs font-semibold text-white bg-brand-500 hover:bg-brand-600 rounded-lg shadow-sm transition-colors duration-200 flex items-center gap-1.5 disabled:opacity-50"
        >
          {triggeringEmail === "System_Manual_Trigger" ? (
            <span className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg
              className="size-4"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          )}
          Send Test Alert Email
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800/40">
          <thead className="bg-gray-50 dark:bg-gray-900/30 text-[11px] font-semibold text-gray-500 uppercase tracking-wider text-left dark:text-gray-400">
            <tr>
              <th className="px-6 py-4">Machine ID</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Failure Risk</th>
              <th className="px-6 py-4">Risk Gauge</th>
              <th className="px-6 py-4">Chief Email Sent</th>
              <th className="px-6 py-4">Last Update</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800/40 text-sm text-gray-700 dark:text-gray-300">
            {machineList.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center text-gray-400 text-xs">
                  No machine telemetry active. Ensure MQTT publisher is streaming to broker.
                </td>
              </tr>
            ) : (
              machineList.map((machine) => {
                const fp = machine.failure_percentage ?? (machine.risk !== undefined ? machine.risk * 100 : 0);
                const isFail = machine.status === "FAILURE" || fp > 80;
                const isWarn = fp > 40 && !isFail;
                
                const timeString = machine.updated_at
                  ? new Date(machine.updated_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })
                  : "N/A";

                return (
                  <tr
                    key={machine.id}
                    className={`hover:bg-gray-50/50 dark:hover:bg-white/[0.01] transition-colors ${
                      isFail ? "bg-red-50/10 dark:bg-red-950/5" : ""
                    }`}
                  >
                    <td className="px-6 py-4 font-bold text-gray-900 dark:text-white">
                      {machine.id}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isFail
                            ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 animate-pulse"
                            : isWarn
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isFail ? "bg-red-500 animate-ping" : isWarn ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                        />
                        {machine.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-900 dark:text-white">
                      {fp.toFixed(2)}%
                    </td>
                    <td className="px-6 py-4 min-w-[150px]">
                      <div className="w-full bg-gray-100 dark:bg-gray-800 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isFail ? "bg-red-500" : isWarn ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(fp, 100)}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {machine.email_sent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-950/20">
                          <svg className="size-3.5" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                            <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                          </svg>
                          Alert Dispatched
                        </span>
                      ) : (
                        <span className="text-gray-400 text-xs">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-gray-500 dark:text-gray-400">
                      {timeString}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleTriggerEmail(machine.id)}
                        disabled={!!triggeringEmail}
                        className="text-xs font-semibold text-brand-500 hover:text-brand-600 dark:text-brand-400 dark:hover:text-brand-300 transition-colors disabled:opacity-50"
                      >
                        {triggeringEmail === machine.id ? "Sending..." : "Dispatch Alert"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
