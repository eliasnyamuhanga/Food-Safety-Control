import { Route, Routes } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { AppLoader } from './components/Loading'
import ProtectedRoute from './components/ProtectedRoute'
import AppShell from './components/AppShell'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import EducationPage from './pages/EducationPage'
import DashboardPage from './pages/DashboardPage'
import MonitoringPage from './pages/MonitoringPage'
import DevicesPage from './pages/DevicesPage'
import LocationsPage from './pages/LocationsPage'
import AlertsPage from './pages/AlertsPage'
import FoodPage from './pages/FoodPage'
import InspectionsPage from './pages/InspectionsPage'
import AnalyticsPage from './pages/AnalyticsPage'
import UsersPage from './pages/UsersPage'
import OrganizationsPage from './pages/OrganizationsPage'
import AuditPage from './pages/AuditPage'
import SettingsPage from './pages/SettingsPage'
import NotFoundPage from './pages/NotFoundPage'

const OPERATIONAL = ['super_admin', 'business_owner', 'food_safety_inspector', 'staff']
const ADMIN = ['super_admin', 'business_owner']
const SUPER = ['super_admin']

export default function App() {
  const { loading } = useAuth()

  if (loading) return <AppLoader />

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/education" element={<EducationPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute roles={OPERATIONAL} />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/locations" element={<LocationsPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/food" element={<FoodPage />} />
          <Route path="/inspections" element={<InspectionsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route element={<ProtectedRoute roles={ADMIN} />}>
            <Route path="/users" element={<UsersPage />} />
            <Route path="/audit" element={<AuditPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={SUPER} />}>
            <Route path="/organizations" element={<OrganizationsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
