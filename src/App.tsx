import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import LoginPage from './features/auth/LoginPage'
import PlaceholderPage from './components/PlaceholderPage'

// HashRouter: no server rewrites needed on GitHub Pages.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/van" element={<PlaceholderPage role="van" />} />
          <Route path="/leader" element={<PlaceholderPage role="leader" />} />
          <Route path="/warehouse" element={<PlaceholderPage role="warehouse" />} />
          <Route path="/admin" element={<PlaceholderPage role="admin" />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
