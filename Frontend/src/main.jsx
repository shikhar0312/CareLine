import { createRoot } from 'react-dom/client'
import StaffLogin from './StaffLogin'
import VisitorBooking from './VisitorBooking'
import './styles.css'

function App() {
  if (window.location.pathname === '/staff' || window.location.pathname === '/staff/') {
    return <StaffLogin />
  }

  return (
    <main>
      <h1>CareLine</h1>
      <p>Hospital booking demo</p>
      <VisitorBooking />
      <a className="staff-link" href="/staff">Staff sign-in</a>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
