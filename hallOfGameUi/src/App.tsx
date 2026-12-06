import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { AdminPage } from './pages/AdminPage';
import { BacklogPage } from './pages/BacklogPage';
import { HallOfFamePage } from './pages/HallOfFamePage';
import { TimelinePage } from './pages/TimelinePage';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
        <Navbar />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8">
          <Routes>
            <Route path="/" element={<TimelinePage />} />
            <Route path="/hall-of-fame" element={<HallOfFamePage />} />
            <Route path="/backlog" element={<BacklogPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <footer className="border-t border-base-300 bg-base-100/60 py-4 text-center text-xs opacity-60">
          Hall of Game · Gaming Timeline, Hall of Fame &amp; Backlog
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
