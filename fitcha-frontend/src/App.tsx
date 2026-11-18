/** Маршруты приложения: адрес страницы → экран из макетов. */
import { Navigate, Route, Routes, Link } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { BugListPage } from "./pages/BugListPage";
import { LoginPage } from "./pages/LoginPage";
import { NewBugPage } from "./pages/NewBugPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to="/bugs" replace />} />
        <Route path="/bugs" element={<BugListPage />} /> {/* Э-03 */}
        <Route path="/bugs/new" element={<NewBugPage />} /> {/* Э-05, Э-05.1 */}
        {/* Карточка бага Э-06…Э-11 пока отключена: адрес ведёт в список.
            Чтобы вернуть — element={<BugPage />} (файл pages/BugPage.tsx сохранён) */}
        <Route path="/bugs/:id" element={<Navigate to="/bugs" replace />} />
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
