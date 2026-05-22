import { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { useWebSocket, MachineState } from "../../context/WebSocketContext";

interface ProductTypeTotals {
  total_type_a: number;
  total_type_b: number;
  total_type_c: number;
}

interface DailySummary {
  date: string;
  total_failure_events: number;
  total_type_a: number;
  total_type_b: number;
  total_type_c: number;
  avg_temp_diff: number;
  max_tool_wear: number;
}

interface MachineDailyHistory {
  date: string;
  output_load: number;
  failure_probability: number;
}

interface FailureLog {
  timestamp: string;
  risk_factor: number;
  rotational_speed: number;
  torque: number;
  tool_wear: number;
  temp_diff: number;
  status: string;
}

export default function IIoTControlRoom() {
  const { machines, connectionStatus } = useWebSocket();
  const [productTotals, setProductTotals] = useState<ProductTypeTotals | null>(null);
  const [dailySummary, setDailySummary] = useState<DailySummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Metrics Sparkline States
  const [assetCountHistory, setAssetCountHistory] = useState<number[]>([]);
  const [criticalIncidentHistory, setCriticalIncidentHistory] = useState<number[]>([]);
  const [throughputHistory, setThroughputHistory] = useState<number[]>([]);
  const [healthHistory, setHealthHistory] = useState<number[]>([]);

  // Selected machine state for Modal slideout
  const [selectedMachine, setSelectedMachine] = useState<MachineState | null>(null);
  const [activeTab, setActiveTab] = useState<"aggregates" | "audit">("aggregates");
  const [machineDailyData, setMachineDailyData] = useState<MachineDailyHistory[]>([]);
  const [machineFailures, setMachineFailures] = useState<FailureLog[]>([]);
  const [loadingModalData, setLoadingModalData] = useState<boolean>(false);

  const machineList = Object.values(machines);

  // Live timer for updated_at timestamps
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch initial analytical data
  useEffect(() => {
    const fetchHistoricalData = async () => {
      try {
        setLoadingHistory(true);
        const [totalsRes, summaryRes] = await Promise.all([
          fetch("http://localhost:8000/api/v1/warehouse/product-type-totals"),
          fetch("http://localhost:8000/api/v1/warehouse/daily-summary")
        ]);

        if (totalsRes.ok) {
          const totals = await totalsRes.json();
          setProductTotals(totals);
        }
        if (summaryRes.ok) {
          const summary = await summaryRes.json();
          setDailySummary(summary);
        }
      } catch (err) {
        console.error("Error loading IIoT analytical data:", err);
      } finally {
        setLoadingHistory(false);
      }
    };
    fetchHistoricalData();
  }, []);

  // Sync sparkline history with live metrics
  useEffect(() => {
    const totalAssets = machineList.length;
    const criticalCount = machineList.filter(
      (m) => m.status === "CRITICAL" || m.status === "FAILURE" || (m.failure_percentage ?? 0) > 80
    ).length;
    const currentThroughput = productTotals
      ? productTotals.total_type_a + productTotals.total_type_b + productTotals.total_type_c
      : 0;
    const isConn = connectionStatus === "connected" ? 1 : 0;

    setAssetCountHistory((prev) => [...prev, totalAssets].slice(-15));
    setCriticalIncidentHistory((prev) => [...prev, criticalCount].slice(-15));
    setThroughputHistory((prev) => [...prev, currentThroughput].slice(-15));
    setHealthHistory((prev) => [...prev, isConn].slice(-15));
  }, [machines, productTotals, connectionStatus]);

  // Fetch individual machine modal logs
  useEffect(() => {
    if (!selectedMachine) return;

    const fetchMachineModalLogs = async () => {
      try {
        setLoadingModalData(true);
        const [dailyRes, failuresRes] = await Promise.all([
          fetch(`http://localhost:8000/api/v1/warehouse/machines/${selectedMachine.id}/daily`),
          fetch(`http://localhost:8000/api/v1/machines/${selectedMachine.id}/failures`)
        ]);

        if (dailyRes.ok) {
          const daily = await dailyRes.json();
          setMachineDailyData(daily);
        }
        if (failuresRes.ok) {
          const failures = await failuresRes.json();
          setMachineFailures(failures);
        }
      } catch (err) {
        console.error(`Error loading logs for machine ${selectedMachine.id}:`, err);
      } finally {
        setLoadingModalData(false);
      }
    };

    fetchMachineModalLogs();
  }, [selectedMachine]);

  // Helper to format seconds ago
  const formatSecondsAgo = (isoString: string) => {
    if (!isoString) return "N/A";
    const updatedDate = new Date(isoString);
    const diffSecs = Math.max(0, Math.floor((currentTime.getTime() - updatedDate.getTime()) / 1000));
    return `${diffSecs}s ago`;
  };

  // Sparkline Chart Options template
  const createSparklineOptions = (color: string): ApexOptions => ({
    chart: {
      sparkline: { enabled: true },
      animations: { enabled: true, easing: "linear", dynamicAnimation: { speed: 300 } } as any,
    },
    stroke: { curve: "smooth", width: 2 },
    colors: [color],
    tooltip: { enabled: false }
  });

  // Kanban lane classification based on actual WS status + failure_percentage thresholds
  const classifyMachine = (m: MachineState): "A" | "B" | "C" => {
    const fp = m.failure_percentage ?? 0;
    if (m.status === "CRITICAL" || m.status === "FAILURE" || fp >= 80) return "C";
    if (m.status === "WARNING" || (fp >= 50 && fp < 80)) return "B";
    return "A"; // NORMAL, OK, or fp < 50
  };

  const laneA = machineList.filter((m) => classifyMachine(m) === "A");
  const laneB = machineList.filter((m) => classifyMachine(m) === "B");
  const laneC = machineList.filter((m) => classifyMachine(m) === "C");

  // SECTION III: Main Fleet Reliability Trends Chart Options
  const fleetSummaryDates = dailySummary.map((d) => d.date);
  const fleetFailureEvents = dailySummary.map((d) => d.total_failure_events);
  const fleetAvgTempDiff = dailySummary.map((d) => d.avg_temp_diff);
  const fleetMaxToolWear = dailySummary.map((d) => d.max_tool_wear);

  const fleetTrendSeries = [
    {
      name: "Daily Failures (Warehouse Data)",
      type: "area",
      data: fleetFailureEvents
    },
    {
      name: "Average Temp Diff (°C)",
      type: "line",
      data: fleetAvgTempDiff
    },
    {
      name: "Max Tool Wear (min)",
      type: "line",
      data: fleetMaxToolWear
    }
  ];

  const fleetTrendOptions: ApexOptions = {
    chart: {
      id: "fleet-reliability-trends",
      fontFamily: "Outfit, sans-serif",
      toolbar: { show: false },
      background: "transparent"
    },
    theme: { mode: "dark" },
    stroke: {
      width: [2, 3, 3],
      curve: "smooth",
      dashArray: [0, 0, 0]
    },
    fill: {
      opacity: [0.15, 0.9, 0.9],
      type: ["gradient", "solid", "solid"],
      gradient: {
        shadeIntensity: 0.5,
        opacityFrom: 0.35,
        opacityTo: 0.05,
        stops: [0, 100]
      }
    },
    xaxis: {
      categories: fleetSummaryDates,
      axisBorder: { show: false },
      labels: { style: { colors: "#9ca3af", fontSize: "11px" } }
    },
    yaxis: [
      {
        title: {
          text: "Daily Failure Events",
          style: { color: "#3B82F6", fontWeight: 600 }
        },
        labels: {
          style: { colors: "#3B82F6" }
        }
      },
      {
        opposite: true,
        title: {
          text: "Physical Telemetry Strain (Temp Delta & Tool Wear)",
          style: { color: "#ef4444", fontWeight: 600 }
        },
        labels: {
          style: { colors: "#ef4444" }
        }
      }
    ],
    colors: ["#3B82F6", "#F59E0B", "#EF4444"],
    grid: {
      borderColor: "rgba(100, 116, 139, 0.12)",
      strokeDashArray: 4
    },
    annotations: {
      yaxis: [
        // Temperature Delta Annotations (primary scale mapped to right axes limits)
        {
          y: 15,
          yAxisIndex: 1,
          borderColor: "#F59E0B",
          strokeDashArray: 4,
          borderWidth: 1.5,
          label: {
            borderColor: "#F59E0B",
            style: { color: "#fff", background: "#F59E0B", fontSize: "10px", fontWeight: "bold" },
            text: "Caution: Heat Dissipation Threshold (15°C)"
          }
        },
        {
          y: 25,
          yAxisIndex: 1,
          borderColor: "#EF4444",
          strokeDashArray: 0,
          borderWidth: 2,
          label: {
            borderColor: "#EF4444",
            style: { color: "#fff", background: "#EF4444", fontSize: "10px", fontWeight: "bold" },
            text: "CRITICAL: Thermal Strain Limit (25°C)"
          }
        },
        // Tool Wear Annotation (max limit 200 min)
        {
          y: 200,
          yAxisIndex: 1,
          borderColor: "#EF4444",
          strokeDashArray: 3,
          borderWidth: 1.5,
          label: {
            borderColor: "#EF4444",
            style: { color: "#fff", background: "#EF4444", fontSize: "10px", fontWeight: "bold" },
            text: "Scheduled Maintenance Limit (200 min)"
          }
        }
      ]
    },
    tooltip: {
      theme: "dark",
      shared: true
    },
    legend: {
      position: "top",
      horizontalAlign: "left",
      labels: { colors: "#e5e7eb" }
    }
  };

  // Tab 1: long term aggregates bar chart
  const modalDailyDates = machineDailyData.map((d) => d.date);
  const modalDailyOutput = machineDailyData.map((d) => d.output_load);

  const modalAggregatesOptions: ApexOptions = {
    chart: { type: "bar", fontFamily: "Outfit, sans-serif", toolbar: { show: false } },
    theme: { mode: "dark" },
    xaxis: {
      categories: modalDailyDates,
      labels: { style: { colors: "#9ca3af", fontSize: "10px" } }
    },
    colors: ["#8B5CF6"],
    plotOptions: {
      bar: {
        borderRadius: 4,
        columnWidth: "50%"
      }
    },
    grid: { borderColor: "rgba(100, 116, 139, 0.12)" },
    yaxis: {
      title: { text: "Daily Output Load (Units)", style: { color: "#8B5CF6" } }
    }
  };

  return (
    <div className="space-y-6 text-gray-200">
      {/* Title Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-boxdark dark:bg-meta-4/20 p-5 rounded-2xl border border-gray-800">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-emerald-500 animate-ping" />
            <h1 className="text-xl font-bold text-white sm:text-2xl tracking-tight">
              IIoT Command Center
            </h1>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Tactical SCADA interface bridging real-time telemetry (TimescaleDB) and long-term analytics.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/40 border border-gray-800 text-xs">
            <span className={`h-2.5 w-2.5 rounded-full ${connectionStatus === "connected" ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
            <span className="font-semibold text-gray-300 capitalize">{connectionStatus}</span>
          </div>
          <span className="text-xs font-semibold text-gray-500">
            {currentTime.toLocaleTimeString()}
          </span>
        </div>
      </div>

      {/* SECTION I: Upper Control Room */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Active Deployment Count */}
        <div className="rounded-xl border border-gray-800 bg-boxdark p-5 flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Asset Deployment</p>
              <h3 className="text-3xl font-bold text-white mt-1">{machineList.length}</h3>
            </div>
            <span className="p-2 bg-blue-950/40 text-blue-400 rounded-lg text-xs font-bold border border-blue-900/30">
              DEPLOYED
            </span>
          </div>
          <div className="h-8 mt-2">
            {assetCountHistory.length > 0 && (
              <Chart
                options={createSparklineOptions("#3B82F6")}
                series={[{ name: "Asset Count", data: assetCountHistory }]}
                type="line"
                height="100%"
              />
            )}
          </div>
        </div>

        {/* KPI 2: Critical Risk Incidents */}
        <div className={`rounded-xl border p-5 flex flex-col justify-between h-36 transition-colors duration-300 ${
          laneC.length > 0 ? "border-red-900/80 bg-red-950/10" : "border-gray-800 bg-boxdark"
        }`}>
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Active Failures</p>
              <h3 className={`text-3xl font-bold mt-1 ${laneC.length > 0 ? "text-meta-1 animate-pulse" : "text-white"}`}>
                {laneC.length}
              </h3>
            </div>
            <span className={`p-2 rounded-lg text-xs font-bold border ${
              laneC.length > 0
                ? "bg-red-950/50 text-red-400 border-red-900/50 animate-pulse"
                : "bg-gray-900 text-gray-500 border-gray-800"
            }`}>
              {laneC.length > 0 ? "ALARM" : "NOMINAL"}
            </span>
          </div>
          <div className="h-8 mt-2">
            {criticalIncidentHistory.length > 0 && (
              <Chart
                options={createSparklineOptions("#ef4444")}
                series={[{ name: "Failures", data: criticalIncidentHistory }]}
                type="line"
                height="100%"
              />
            )}
          </div>
        </div>

        {/* KPI 3: Live Run Throughput */}
        <div className="rounded-xl border border-gray-800 bg-boxdark p-5 flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <div className="w-full">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Live Run Throughput</p>
              <div className="flex justify-between items-end mt-1.5">
                <span className="text-lg font-bold text-white">
                  {productTotals ? productTotals.total_type_a + productTotals.total_type_b + productTotals.total_type_c : 0}
                </span>
                <div className="flex gap-2 text-[10px] text-gray-400">
                  <span>A: <strong className="text-white">{productTotals?.total_type_a}</strong></span>
                  <span>B: <strong className="text-white">{productTotals?.total_type_b}</strong></span>
                  <span>C: <strong className="text-white">{productTotals?.total_type_c}</strong></span>
                </div>
              </div>
            </div>
          </div>
          <div className="h-8 mt-2">
            {throughputHistory.length > 0 && (
              <Chart
                options={createSparklineOptions("#10B981")}
                series={[{ name: "Throughput", data: throughputHistory }]}
                type="line"
                height="100%"
              />
            )}
          </div>
        </div>

        {/* KPI 4: Pipeline Health */}
        <div className="rounded-xl border border-gray-800 bg-boxdark p-5 flex flex-col justify-between h-36">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">WebSocket Ingestion</p>
              <h3 className="text-sm font-semibold text-gray-300 mt-2 flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${connectionStatus === "connected" ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
                {connectionStatus === "connected" ? "Pipeline Live" : "Offline"}
              </h3>
            </div>
            <span className="p-2 bg-purple-950/40 text-purple-400 rounded-lg text-xs font-bold border border-purple-900/30">
              100 ms
            </span>
          </div>
          <div className="h-8 mt-2">
            {healthHistory.length > 0 && (
              <Chart
                options={createSparklineOptions("#8B5CF6")}
                series={[{ name: "Health Connection", data: healthHistory }]}
                type="line"
                height="100%"
              />
            )}
          </div>
        </div>
      </div>

      {/* SECTION II: Fleet Overview Panel (Kanban Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lane A: OK */}
        <div className="rounded-2xl border border-gray-800 bg-boxdark p-5">
          <div className="flex justify-between items-center mb-4 border-b border-gray-800 pb-3">
            <h3 className="font-bold text-white flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Safe Operation Loop
            </h3>
            <span className="text-xs bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 px-2.5 py-0.5 rounded-full">
              {laneA.length} Active
            </span>
          </div>

          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1 no-scrollbar">
            {laneA.length === 0 ? (
              <div className="h-20 flex items-center justify-center border border-dashed border-gray-800 rounded-xl text-gray-500 text-xs">
                No nominal assets in state
              </div>
            ) : (
              laneA.map((m) => {
                const fp = m.failure_percentage ?? 0;
                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedMachine(m)}
                    className="cursor-pointer bg-black/35 hover:bg-black/50 border border-gray-800 hover:border-gray-700 transition-all rounded-xl p-4 space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-white text-sm">{m.machine_name || m.id}</h4>
                        <span className="text-[10px] text-gray-500 font-medium">ID: {m.id}</span>
                      </div>
                      <span className="text-[10px] text-gray-400 bg-gray-800 px-2 py-0.5 rounded-md font-semibold">
                        {formatSecondsAgo(m.updated_at)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-gray-400">Failure Risk</span>
                        <span className="font-bold text-emerald-400">{fp.toFixed(2)}%</span>
                      </div>
                      <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.min(fp, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Lane B: WARNING */}
        <div className="rounded-2xl border border-gray-800 bg-boxdark p-5">
          <div className="flex justify-between items-center mb-4 border-b border-gray-800 pb-3">
            <h3 className="font-bold text-white flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              Warning State Matrix
            </h3>
            <span className="text-xs bg-amber-950/40 text-amber-400 border border-amber-900/30 px-2.5 py-0.5 rounded-full">
              {laneB.length} Warning
            </span>
          </div>

          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1 no-scrollbar">
            {laneB.length === 0 ? (
              <div className="h-20 flex items-center justify-center border border-dashed border-gray-800 rounded-xl text-gray-500 text-xs">
                No warning assets detected
              </div>
            ) : (
              laneB.map((m) => {
                const fp = m.failure_percentage ?? 50;
                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedMachine(m)}
                    className="cursor-pointer bg-black/35 hover:bg-black/50 border border-amber-500/40 hover:border-amber-500 transition-all rounded-xl p-4 space-y-3 shadow-[0_0_10px_rgba(245,158,11,0.05)] animate-pulse"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-white text-sm">{m.machine_name || m.id}</h4>
                        <span className="text-[10px] text-gray-500 font-medium">ID: {m.id}</span>
                      </div>
                      <span className="text-[10px] text-gray-400 bg-gray-800 px-2 py-0.5 rounded-md font-semibold">
                        {formatSecondsAgo(m.updated_at)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-gray-400">Failure Risk</span>
                        <span className="font-bold text-amber-400">{fp.toFixed(2)}%</span>
                      </div>
                      <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${Math.min(fp, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Lane C: CRITICAL */}
        <div className="rounded-2xl border border-gray-800 bg-boxdark p-5">
          <div className="flex justify-between items-center mb-4 border-b border-gray-800 pb-3">
            <h3 className="font-bold text-white flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
              Active Machine Failure
            </h3>
            <span className="text-xs bg-red-950/40 text-red-400 border border-red-900/30 px-2.5 py-0.5 rounded-full animate-pulse">
              {laneC.length} Critical
            </span>
          </div>

          <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1 no-scrollbar">
            {laneC.length === 0 ? (
              <div className="h-20 flex items-center justify-center border border-dashed border-gray-800 rounded-xl text-gray-500 text-xs">
                Zero critical anomalies active
              </div>
            ) : (
              laneC.map((m) => {
                const fp = m.failure_percentage ?? 85;
                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedMachine(m)}
                    className="cursor-pointer bg-red-500/5 hover:bg-red-500/10 border border-red-500 hover:border-red-400 transition-all rounded-xl p-4 space-y-3 shadow-[0_0_12px_rgba(239,68,68,0.1)]"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h4 className="font-bold text-white text-sm">{m.machine_name || m.id}</h4>
                          <span className="flex h-2 w-2 relative">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-500 font-medium">ID: {m.id}</span>
                      </div>
                      <span className="text-[10px] text-gray-400 bg-gray-800 px-2 py-0.5 rounded-md font-semibold">
                        {formatSecondsAgo(m.updated_at)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-gray-400">Failure Risk</span>
                        <span className="font-bold text-red-500 animate-pulse">{fp.toFixed(2)}%</span>
                      </div>
                      <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-red-500 animate-pulse"
                          style={{ width: `${Math.min(fp, 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[10px]">
                      {m.email_sent ? (
                        <span className="px-2 py-0.5 rounded bg-red-950/60 text-red-400 border border-red-900/50 font-bold uppercase tracking-wider animate-pulse">
                          [EMAIL DISPATCHED]
                        </span>
                      ) : (
                        <span className="text-gray-500">Standing by</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* SECTION III: Fleet Reliability Trends Chart */}
      <div className="rounded-2xl border border-gray-800 bg-boxdark p-5">
        <div className="mb-4">
          <h3 className="text-lg font-bold text-white">Fleet Reliability Trends</h3>
          <p className="text-xs text-gray-400">
            Correlating daily total failures (Warehouse area) against physical temperature delta & tool wear limits.
          </p>
        </div>
        <div className="h-[360px]">
          {loadingHistory ? (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-gray-500">
              <div className="h-6 w-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs">Hydrating analytics data warehouse timeline...</span>
            </div>
          ) : (
            <Chart
              options={fleetTrendOptions}
              series={fleetTrendSeries}
              height="100%"
            />
          )}
        </div>
      </div>

      {/* MACHINE PROFILE MODAL WORKSPACE (SLIDE-OUT MODE) */}
      {selectedMachine && (
        <div className="fixed inset-0 z-999 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity duration-300">
          {/* Backdrop Click Dismiss */}
          <div className="absolute inset-0" onClick={() => setSelectedMachine(null)} />

          {/* Slideout Content */}
          <div className="relative w-full max-w-xl bg-boxdark border-l border-gray-800 shadow-2xl h-full flex flex-col justify-between z-10 p-6 overflow-y-auto">
            {/* Modal Header */}
            <div>
              <div className="flex justify-between items-start border-b border-gray-800 pb-4 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    🔧 Asset Profile: {selectedMachine.machine_name || selectedMachine.id}
                  </h3>
                  <span className="text-xs text-gray-400 font-medium">Node ID Reference: {selectedMachine.id}</span>
                </div>
                <button
                  onClick={() => setSelectedMachine(null)}
                  className="p-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-lg transition-colors"
                >
                  <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Real-time Parameters profile */}
              <div className="bg-black/30 border border-gray-800 rounded-xl p-4 grid grid-cols-3 gap-4 mb-6">
                <div className="text-left">
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Live Status</span>
                  <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    selectedMachine.status === "CRITICAL" || selectedMachine.status === "FAILURE"
                      ? "bg-red-500/10 text-red-500 animate-pulse"
                      : selectedMachine.status === "WARNING"
                      ? "bg-amber-500/10 text-amber-500"
                      : "bg-emerald-500/10 text-emerald-500"
                  }`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${
                      selectedMachine.status === "CRITICAL" || selectedMachine.status === "FAILURE" ? "bg-red-500" : selectedMachine.status === "WARNING" ? "bg-amber-500" : "bg-emerald-500"
                    }`} />
                    {selectedMachine.status}
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Probability</span>
                  <span className="text-sm font-bold text-white block mt-1">
                    {(selectedMachine.failure_probability !== undefined ? selectedMachine.failure_probability : selectedMachine.risk).toFixed(4)}
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Alert Dispatch</span>
                  <span className="text-sm font-semibold text-white block mt-1">
                    {selectedMachine.email_sent ? "DISPATCHED" : "STANDBY"}
                  </span>
                </div>
              </div>

              {/* Tab Selector */}
              <div className="flex border-b border-gray-800 mb-4">
                <button
                  onClick={() => setActiveTab("aggregates")}
                  className={`px-4 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeTab === "aggregates"
                      ? "border-purple-500 text-purple-400"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  Star Schema Long-Term Aggregates
                </button>
                <button
                  onClick={() => setActiveTab("audit")}
                  className={`px-4 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeTab === "audit"
                      ? "border-purple-500 text-purple-400"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  Hot Path Anomaly Audit Log
                </button>
              </div>

              {/* Tab Content */}
              {loadingModalData ? (
                <div className="h-44 flex flex-col items-center justify-center gap-2 text-gray-500">
                  <div className="h-5 w-5 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">Fetching asset time-series logs...</span>
                </div>
              ) : activeTab === "aggregates" ? (
                <div className="space-y-4">
                  <p className="text-[11px] text-gray-400">
                    Grouped Daily Output load aggregates retrieved from Star Schema Data Warehouse.
                  </p>
                  <div className="h-48 bg-black/25 rounded-xl border border-gray-800/60 p-2">
                    {machineDailyData.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-gray-600">
                        No warehouse data loaded
                      </div>
                    ) : (
                      <Chart
                        options={modalAggregatesOptions}
                        series={[{ name: "Daily Output Load", data: modalDailyOutput }]}
                        type="bar"
                        height="100%"
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <p className="text-[11px] text-gray-400">
                      TimescaleDB stream: Last 20 raw anomaly events (Safety Limit checks highlighted).
                    </p>
                  </div>
                  <div className="overflow-x-auto max-h-[300px] border border-gray-800 rounded-xl">
                    <table className="min-w-full divide-y divide-gray-800 text-left text-xs">
                      <thead className="bg-black/45 text-gray-400 font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="px-3 py-2">Timestamp</th>
                          <th className="px-3 py-2">Risk</th>
                          <th className="px-3 py-2">Speed (RPM)</th>
                          <th className="px-3 py-2">Torque (Nm)</th>
                          <th className="px-3 py-2">Tool Wear</th>
                          <th className="px-3 py-2">Temp Diff</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800/60 text-gray-300">
                        {machineFailures.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                              No hot path anomalies recorded
                            </td>
                          </tr>
                        ) : (
                          machineFailures.map((log, i) => {
                            const isSpeedBreached = log.rotational_speed > 2800;
                            const isTorqueBreached = log.torque < 15 || log.torque > 60;
                            const isTempBreached = log.status === "CRITICAL";

                            return (
                              <tr
                                key={i}
                                className={log.status === "CRITICAL" ? "bg-red-500/10" : ""}
                              >
                                <td className="px-3 py-2 font-mono text-[10px]">
                                  {new Date(log.timestamp).toLocaleTimeString()}
                                </td>
                                <td className="px-3 py-2 font-semibold">
                                  {log.risk_factor.toFixed(2)}
                                </td>
                                <td className={`px-3 py-2 font-bold ${isSpeedBreached ? "text-red-500" : ""}`}>
                                  {log.rotational_speed}
                                </td>
                                <td className={`px-3 py-2 font-bold ${isTorqueBreached ? "text-amber-500" : ""}`}>
                                  {log.torque}
                                </td>
                                <td className="px-3 py-2">
                                  {log.tool_wear} min
                                </td>
                                <td className="px-3 py-2">
                                  {isTempBreached ? (
                                    <span className="bg-red-500/25 text-red-400 border border-red-800/40 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                      {log.temp_diff.toFixed(1)}°C
                                    </span>
                                  ) : (
                                    <span>{log.temp_diff.toFixed(1)}°C</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="border-t border-gray-800 pt-4 mt-6 flex justify-end">
              <button
                onClick={() => setSelectedMachine(null)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs rounded-lg transition-colors"
              >
                Close Asset Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
