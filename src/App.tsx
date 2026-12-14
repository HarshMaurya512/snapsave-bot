import React, { useEffect, useState } from 'react';
import { DashboardData } from './types';
import { FloatingAssistant } from './components/FloatingAssistant';
import { Dashboard } from './components/Dashboard';

export const App: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);

  const params = new URLSearchParams(window.location.search);
  const view = params.get('view') === 'popup' ? 'popup' : 'dashboard';

  useEffect(() => {
    void window.snapsave.getDashboardData().then((data) => {
      setDashboardData(data);
    });

    const unsub = window.snapsave.onDashboardUpdated((data) => {
      setDashboardData(data);
    });

    return unsub;
  }, []);

  useEffect(() => {
    const theme = dashboardData?.settings.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [dashboardData?.settings.theme]);

  if (!dashboardData) {
    return null;
  }

  if (view === 'popup') {
    return (
      <FloatingAssistant
        settings={dashboardData.settings}
        onSettingsChanged={(updated) =>
          setDashboardData((prev) => (prev ? { ...prev, settings: updated } : prev))
        }
      />
    );
  }

  return <Dashboard data={dashboardData} onDataChange={setDashboardData} />;
};

export default App;
