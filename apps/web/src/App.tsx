import { AuthProvider } from './context/AuthContext';
import { MatchCentrePage } from './pages/MatchCentrePage';

export function App() {
  return (
    <AuthProvider>
      <MatchCentrePage />
    </AuthProvider>
  );
}

export default App;
