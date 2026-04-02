import { useAuth } from './contexts/AuthContext';
import { Auth } from './components/Auth';
import { OwnerDashboard } from './components/OwnerDashboard';
import { BorrowerDashboard } from './components/BorrowerDashboard';
import { ProfileSetup } from './components/ProfileSetup';
import { useEffect, useState } from 'react';
import { initOneSignal } from './lib/onesignal';


function App() {
  const { session, user, loading } = useAuth();
  const [activeView, setActiveView] = useState('dashboard');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    initOneSignal();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-cyan-50 flex items-center justify-center">
        <div className="text-gray-600 text-lg">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  if (!user) {
    return <ProfileSetup />;
  }


  if (user.role === 'owner') {
    return <OwnerDashboard activeView={activeView} onViewChange={setActiveView} searchTerm={searchTerm} onSearch={setSearchTerm} />;
  }

  return <BorrowerDashboard activeView={activeView} onViewChange={setActiveView} searchTerm={searchTerm} onSearch={setSearchTerm} />;
}

export default App;
