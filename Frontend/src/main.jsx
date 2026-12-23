import { createRoot } from 'react-dom/client'
import './styles.css'

function App() {
  return (
    <main>
      <h1>CareLine</h1>
      <p>Hospital booking demo</p>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
