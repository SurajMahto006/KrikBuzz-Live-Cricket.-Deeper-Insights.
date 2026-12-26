import { AppShell } from './components/layout/AppShell';
import { useApiHealth } from './hooks/useApiHealth';
import { LandingPage } from './pages/LandingPage';

export function App() {
  const health = useApiHealth();

  return (
    <AppShell apiStatus={health.status}>
      <LandingPage health={health} />
    </AppShell>
  );
}

export default App;
