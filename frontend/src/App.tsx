import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SessionProvider } from './context/SessionContext';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { PlayerUniversePage } from './pages/PlayerUniversePage';
import { RoomHubPage } from './pages/RoomHubPage';
import { RoomLobbyPage } from './pages/RoomLobbyPage';
import { DraftArenaPage } from './pages/DraftArenaPage';
import { SquadBuilderPage } from './pages/SquadBuilderPage';
import { PlayingXIPresentationPage } from './pages/PlayingXIPresentationPage';
import { TeamGalleryPage } from './pages/TeamGalleryPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-[#080A12] text-white flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/players" element={<PlayerUniversePage />} />
              <Route path="/room-hub" element={<RoomHubPage />} />
              <Route path="/room/:code" element={<RoomLobbyPage />} />
              <Route path="/room/:code/draft" element={<DraftArenaPage />} />
              <Route path="/room/:code/squad" element={<SquadBuilderPage />} />
              <Route path="/room/:code/presentation/:participantId" element={<PlayingXIPresentationPage />} />
              <Route path="/room/:code/gallery" element={<TeamGalleryPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </SessionProvider>
  );
}

