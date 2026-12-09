import { Navigate, Route, Routes, Link } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { BugListPage } from "./pages/BugListPage";
import { LoginPage } from "./pages/LoginPage";
import { NewBugPage } from "./pages/NewBugPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { BugPage } from "./pages/BugPage";
import { RegisterPage } from "./pages/RegisterPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to="/bugs" replace />} />
        <Route path="/bugs" element={<BugListPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/bugs/new" element={<NewBugPage />} />
        <Route path="/bugs/:id" element={<BugPage />} />
        <Route
          path="*"
          element={
            <div className="empty-state card">
              <h2>Страница не найдена</h2>
              <Link to="/bugs">К списку багов</Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
