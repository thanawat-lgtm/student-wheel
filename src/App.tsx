import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DisplayPage } from './pages/DisplayPage';
import { StationPage } from './pages/StationPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DisplayPage />} />
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/station/:id" element={<StationPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/display" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
