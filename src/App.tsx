import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { LoadingScreen } from './components/common/LoadingScreen';
import { SetupNotice } from './components/common/SetupNotice';
import { LoginPage } from './pages/Login/LoginPage';
import { RegisterPage } from './pages/Register/RegisterPage';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { CreateQuizPage } from './pages/CreateQuiz/CreateQuizPage';
import { JoinRoomPage } from './pages/JoinRoom/JoinRoomPage';
import { WaitingRoomPage } from './pages/WaitingRoom/WaitingRoomPage';
import { LiveQuizPage } from './pages/LiveQuiz/LiveQuizPage';
import { ResultsPage } from './pages/Results/ResultsPage';
import { HistoryPage } from './pages/History/HistoryPage';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingScreen />;
  if (!user) {
    const redirect = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return <>{children}</>;
};

const RedirectIfAuthed: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  const { configured } = useAuth();

  if (!configured) {
    return <SetupNotice />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <RedirectIfAuthed>
              <LoginPage />
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/register"
          element={
            <RedirectIfAuthed>
              <RegisterPage />
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/create-quiz"
          element={
            <RequireAuth>
              <CreateQuizPage />
            </RequireAuth>
          }
        />
        <Route
          path="/join"
          element={
            <RequireAuth>
              <JoinRoomPage />
            </RequireAuth>
          }
        />
        <Route
          path="/room/:roomId/waiting"
          element={
            <RequireAuth>
              <WaitingRoomPage />
            </RequireAuth>
          }
        />
        <Route
          path="/room/:roomId/live"
          element={
            <RequireAuth>
              <LiveQuizPage />
            </RequireAuth>
          }
        />
        <Route
          path="/room/:roomId/results"
          element={
            <RequireAuth>
              <ResultsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/history"
          element={
            <RequireAuth>
              <HistoryPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
