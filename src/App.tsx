import { useEffect } from 'react';
import { ANGLES } from './lib/constants';
import { useMruvLab } from './hooks/useMruvLab';
import { serialSupported } from './hooks/useSerial';
import { TopBar } from './components/TopBar';
import { ControlPanel } from './components/ControlPanel';
import { RampViewer } from './components/RampViewer';
import { DataMonitor } from './components/DataMonitor';
import { ReportModal } from './components/ReportModal';

export default function App() {
  const lab = useMruvLab();
  const { setReportOpen } = lab;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReportOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setReportOpen]);

  return (
    <div className="h-full flex flex-col">
      <TopBar lab={lab} />
      {!serialSupported && (
        <div className="bg-rojo text-white text-sm font-semibold px-5 py-2">
          Este navegador no soporta Web Serial. Usa Google Chrome o Microsoft Edge para conectar el Arduino (el Modo
          Simulación funciona igual).
        </div>
      )}
      <main className="flex-1 min-h-0 overflow-auto p-3 flex flex-col gap-3">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-3 lg:h-[50vh] lg:min-h-[400px] shrink-0">
          <ControlPanel lab={lab} />
          <RampViewer
            angleDeg={ANGLES[lab.angle].deg}
            phase={lab.phase}
            events={lab.events}
            sensors={lab.sensors}
            motorLevel={lab.motor}
            ultrasonicCm={lab.ultrasonicCm}
          />
        </div>
        <DataMonitor lab={lab} />
      </main>
      {lab.reportOpen && lab.runs.length > 0 && <ReportModal runs={lab.runs} onClose={() => setReportOpen(false)} />}
    </div>
  );
}
