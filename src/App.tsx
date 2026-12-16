import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import RequireRole from './components/RequireRole'
import { homeFor } from './lib/roles'
import LoginPage from './features/auth/LoginPage'
import VanHome from './features/van/VanHome'
import OrderEditor from './features/van/OrderEditor'
import OrdersBoard from './features/warehouse/OrdersBoard'
import OrderView from './features/warehouse/OrderView'
import PrintDay from './features/warehouse/PrintDay'
import VansOverview from './features/warehouse/VansOverview'
import CatalogTab from './features/admin/CatalogTab'
import AdminPage from './features/admin/AdminPage'
import TranslationsPage from './features/translations/TranslationsPage'
import AccountPage from './features/account/AccountPage'
import { AuthProvider, useAuth } from './lib/auth'

const STAFF = ['leader', 'warehouse', 'admin'] as const

function Home() {
  const { profile, loading } = useAuth()
  if (loading) return null
  return <Navigate to={profile ? homeFor(profile.role) : '/login'} replace />
}

// HashRouter: no server rewrites needed on GitHub Pages.
export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/van" element={<RequireRole roles={['van']}><VanHome /></RequireRole>} />
            <Route path="/van/order/:id" element={<RequireRole roles={['van']}><OrderEditor /></RequireRole>} />
            <Route path="/orders" element={<RequireRole roles={[...STAFF]}><OrdersBoard /></RequireRole>} />
            <Route path="/orders/:id" element={<RequireRole roles={[...STAFF]}><OrderView /></RequireRole>} />
            <Route path="/print/:date" element={<RequireRole roles={[...STAFF]}><PrintDay /></RequireRole>} />
            <Route path="/vans" element={<RequireRole roles={['warehouse']}><VansOverview /></RequireRole>} />
            <Route path="/catalog" element={<RequireRole roles={['warehouse']}><CatalogTab /></RequireRole>} />
            <Route path="/account" element={<RequireRole roles={[...STAFF]}><AccountPage /></RequireRole>} />
            <Route path="/translations" element={<RequireRole roles={['admin', 'leader']}><TranslationsPage /></RequireRole>} />
            <Route path="/admin/:tab?" element={<RequireRole roles={['admin', 'leader']}><AdminPage /></RequireRole>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
