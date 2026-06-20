import { useState } from 'react'
import { ThemeProvider } from './ThemeContext'
import AuthPage    from './pages/AuthPage'
import LandingPage from './pages/LandingPage'
import Dashboard   from './pages/Dashboard'
import StationPage from './pages/StationPage'
import { isAuthenticated, logout, getRole } from './services/auth'

function AppInner() {
  const [currentPage, setCurrentPage] = useState(() => {
    if (!isAuthenticated()) return 'auth'
    return getRole() === 'station' ? 'station' : 'landing'
  })

  const handleAuthenticated = () => {
    setCurrentPage(getRole() === 'station' ? 'station' : 'landing')
  }

  const handleNavigate = (page) => setCurrentPage(page)

  const handleLogout = () => {
    logout()
    setCurrentPage('auth')
  }

  if (currentPage === 'auth')    return <AuthPage    onAuthenticated={handleAuthenticated} />
  if (currentPage === 'station') return <StationPage onLogout={handleLogout} />
  if (currentPage === 'landing') return <LandingPage onNavigate={handleNavigate} onLogout={handleLogout} />
  return <Dashboard onLogout={handleLogout} />
}

export default function App() {
  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  )
}