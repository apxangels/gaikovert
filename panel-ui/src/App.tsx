import { Link, Route, Routes } from "react-router-dom";
import ScenarioListPage from "./pages/ScenarioListPage";
import ScenarioCreatePage from "./pages/ScenarioCreatePage";
import ScenarioDetailPage from "./pages/ScenarioDetailPage";
import ScriptsPage from "./pages/ScriptsPage";
import HostsPage from "./pages/HostsPage";

export default function App() {
  return (
    <div className="app">
      <nav className="navbar">
        <Link to="/">Сценарии</Link>
        <Link to="/hosts">Машины</Link>
        <Link to="/library/scripts">Библиотека скриптов</Link>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<ScenarioListPage />} />
          <Route path="/scenarios/new" element={<ScenarioCreatePage />} />
          <Route path="/scenarios/:id" element={<ScenarioDetailPage />} />
          <Route path="/hosts" element={<HostsPage />} />
          <Route path="/library/scripts" element={<ScriptsPage />} />
        </Routes>
      </main>
    </div>
  );
}
