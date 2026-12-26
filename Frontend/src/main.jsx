import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import OnlineBooking from './OnlineBooking'
import StaffLogin from './StaffLogin'
import VisitorBooking from './VisitorBooking'
import { formatBookingDate, patientCopy } from './patientCopy'
import './styles.css'

function patientUrl(path, language) {
  return language === 'hi' ? `${path}?lang=hi` : path
}

function Home({ language }) {
  const strings = patientCopy[language]
  return (
    <main id="main" className="page home">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <p className="eyebrow">{strings.portal}</p>
          <h1 id="hero-title">{strings.hero}</h1>
          <p className="lede">{strings.intro}</p>
          <div className="visitor-actions">
            <a className="button" href={patientUrl('/book-online', language)}>{strings.online}</a>
            <a className="button secondary" href={patientUrl('/book-by-voice', language)}>{strings.voice}</a>
          </div>
        </div>
        <aside className="today">
          <span className="queue-symbol" aria-hidden="true"><i /><i /><i /></span>
          <h2>{strings.today}</h2>
          <p>{formatBookingDate(new Date(), language)}</p>
          <small>{strings.timeZone}</small>
        </aside>
      </section>
      <section className="steps" aria-labelledby="steps-title">
        <h2 id="steps-title">{strings.steps}</h2>
        <ol>
          {strings.instructions.map(([title, body], index) => (
            <li key={title}><span aria-hidden="true">{index + 1}</span><h3>{title}</h3><p>{body}</p></li>
          ))}
        </ol>
      </section>
    </main>
  )
}

function App() {
  const [language, setLanguage] = useState(() =>
    new URLSearchParams(window.location.search).get('lang') === 'hi' ? 'hi' : 'en',
  )
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  const staff = path === '/staff' || path === '/staff/dashboard'
  const pageLanguage = staff ? 'en' : language
  const strings = patientCopy[pageLanguage]

  useEffect(() => { document.documentElement.lang = pageLanguage }, [pageLanguage])

  function changeLanguage(event) {
    const next = event.target.value
    window.history.replaceState(null, '', patientUrl(path, next))
    setLanguage(next)
  }

  return (
    <>
      <a className="skip-link" href="#main">{strings.skip}</a>
      <header className="portal-header">
        <div className="header-inner wrap">
          <a className="brand" href={patientUrl('/', language)}><span aria-hidden="true">+</span> CareLine</a>
          <nav aria-label={strings.navigation}>
            {[['/', strings.home], ['/book-online', strings.online], ['/book-by-voice', strings.voice]].map(([href, label]) => (
              <a key={href} href={patientUrl(href, language)} aria-current={path === href ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
          <div className="header-actions">
            {!staff && (
              <select aria-label={strings.language} value={language} onChange={changeLanguage}>
                <option value="en" lang="en">English</option>
                <option value="hi" lang="hi">हिन्दी</option>
              </select>
            )}
            <a className="staff-link" href="/staff" aria-current={staff ? 'page' : undefined}>{strings.staff}</a>
          </div>
        </div>
      </header>
      <div className="demo-notice"><div className="wrap">{strings.demo}</div></div>
      {path === '/' ? <Home language={language} /> :
        path === '/book-online' ? <OnlineBooking language={language} /> :
        path === '/book-by-voice' ? <VisitorBooking language={language} /> :
        staff ? <StaffLogin /> :
        <main id="main" className="page narrow"><h1>{strings.notFound}</h1><a href={patientUrl('/', language)}>{strings.home}</a></main>}
      <footer><div className="wrap"><strong>CareLine</strong><span>{strings.footer}</span></div></footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
