import IIoTControlRoom from "../../components/iiot/IIoTControlRoom";
import PageMeta from "../../components/common/PageMeta";

export default function Home() {
  return (
    <>
      <PageMeta
        title="Industrial IoT Asset Management & Fleet Reliability Command Center"
        description="Grafana-style enterprise IIoT dashboard streaming live MQTT telemetry via WebSockets and daily warehouse analytics."
      />
      <div className="space-y-6">
        <IIoTControlRoom />
      </div>
    </>
  );
}
