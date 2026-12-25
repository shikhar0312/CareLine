import { useState } from 'react'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
const copy = {
  en: {
    heading: 'Book a token for today',
    warning: 'Demo only. Use a made-up name and address. Do not enter real patient information.',
    disclosure: 'Your typed replies and draft booking details are sent to Google Gemini to extract the booking fields.',
    code: 'Demo access code',
    start: 'Start booking',
    initialPrompt: 'Enter a made-up full name, house or street, area or village, and city.',
    correctionPrompt: 'Tell us which detail to change and what to replace it with.',
    reply: 'Your reply',
    send: 'Send reply',
    review: 'Review your booking details',
    fields: ['Full name', 'House or street', 'Area or village', 'City'],
    correct: 'Correct details',
    confirm: 'Confirm and book',
    busy: 'Working…',
    receipt: 'Booking saved',
    token: 'Your token',
    date: 'Booking date',
    expired: 'Your demo session expired. Enter the code to start again.',
    wrongCode: 'The demo access code is incorrect.',
    limited: 'Too many requests. Wait a minute and try again.',
    unavailable: 'Booking is temporarily unavailable. Try again.',
    unknownSave: 'The save could not be confirmed. Check with staff before trying again.',
  },
  hi: {
    heading: 'आज का टोकन बुक करें',
    warning: 'यह केवल डेमो है। काल्पनिक नाम और पता इस्तेमाल करें। किसी असली मरीज़ की जानकारी न दें।',
    disclosure: 'बुकिंग की जानकारी निकालने के लिए आपके लिखे जवाब और बुकिंग का ड्राफ़्ट Google Gemini को भेजे जाते हैं।',
    code: 'डेमो का कोड',
    start: 'बुकिंग शुरू करें',
    initialPrompt: 'काल्पनिक पूरा नाम, मकान या सड़क, इलाका या गाँव और शहर लिखें।',
    correctionPrompt: 'बताएं कि कौन-सी जानकारी बदलनी है और उसकी जगह क्या लिखना है।',
    reply: 'आपका जवाब',
    send: 'जवाब भेजें',
    review: 'अपनी बुकिंग की जानकारी जाँचें',
    fields: ['पूरा नाम', 'मकान या सड़क', 'इलाका या गाँव', 'शहर'],
    correct: 'जानकारी सुधारें',
    confirm: 'पुष्टि करें और बुक करें',
    busy: 'कृपया प्रतीक्षा करें…',
    receipt: 'बुकिंग हो गई',
    token: 'आपका टोकन',
    date: 'बुकिंग की तारीख',
    expired: 'डेमो सत्र समाप्त हो गया है। फिर से शुरू करने के लिए कोड डालें।',
    wrongCode: 'डेमो का कोड गलत है।',
    limited: 'बहुत ज़्यादा अनुरोध भेजे गए हैं। एक मिनट बाद फिर कोशिश करें।',
    unavailable: 'बुकिंग अभी उपलब्ध नहीं है। फिर से कोशिश करें।',
    unknownSave: 'बुकिंग की पुष्टि नहीं हो सकी। दोबारा कोशिश करने से पहले स्टाफ़ से पूछें।',
  },
}

const fieldNames = ['patient_name', 'house_or_street', 'area_or_village', 'city']

async function post(path, payload, token) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    cache: 'no-store',
    redirect: 'error',
  })
  return { status: response.status, data: response.ok ? await response.json() : null }
}

export default function VisitorBooking() {
  const [language, setLanguage] = useState('en')
  const [code, setCode] = useState('')
  const [session, setSession] = useState('')
  const [reply, setReply] = useState('')
  const [turn, setTurn] = useState(null)
  const [correcting, setCorrecting] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [saveUnknown, setSaveUnknown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const strings = copy[language]

  function requestError(status) {
    if (status === 401) {
      setSession('')
      setTurn(null)
      setReply('')
      setCorrecting(false)
      setMessage('expired')
    } else if (status === 429) {
      setMessage('limited')
    } else if (status === 403) {
      setMessage('wrongCode')
    } else {
      setMessage('unavailable')
    }
  }

  async function start(event) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    try {
      const { status, data } = await post('/demo/session', { code })
      if (status === 201 && typeof data?.token === 'string') setSession(data.token)
      else requestError(status)
    } catch {
      setMessage('unavailable')
    } finally {
      setCode('')
      setBusy(false)
    }
  }

  async function send(event) {
    event.preventDefault()
    if (!reply.trim()) return
    setMessage('')
    setBusy(true)
    try {
      const { status, data } = await post('/voice/turn', { reply, language }, session)
      if (status === 200 && (data?.status === 'review' || data?.status === 'collecting')) {
        setTurn(data)
        setCorrecting(false)
        setReply('')
      } else {
        requestError(status)
      }
    } catch {
      setMessage('unavailable')
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setMessage('')
    setBusy(true)
    try {
      const { status, data } = await post('/voice/bookings', {
        confirmed: true,
        review_id: turn.review_id,
      }, session)
      if (status === 201 && Number.isInteger(data?.token) && data.token > 0 && data.booking_date) {
        setReceipt(data)
        setTurn(null)
        setSession('')
      } else if (status === 401 || status === 429) {
        requestError(status)
      } else {
        lockUncertainSave()
      }
    } catch {
      lockUncertainSave()
    } finally {
      setBusy(false)
    }
  }

  function lockUncertainSave() {
    setTurn(null)
    setSession('')
    setSaveUnknown(true)
    setMessage('unknownSave')
  }

  const review = turn?.status === 'review'
  const prompt = correcting ? strings.correctionPrompt : turn?.prompt || strings.initialPrompt

  return (
    <section className="visitor-booking" lang={language} aria-labelledby="visitor-heading">
      <div className="visitor-languages" aria-label="Booking language">
        <button type="button" lang="en" aria-pressed={language === 'en'} disabled={busy || !!session}
          onClick={() => setLanguage('en')}>English</button>
        <button type="button" lang="hi" aria-pressed={language === 'hi'} disabled={busy || !!session}
          onClick={() => setLanguage('hi')}>हिन्दी</button>
      </div>
      <h2 id="visitor-heading">{strings.heading}</h2>
      {!receipt && !saveUnknown && (
        <>
          <p className="visitor-warning"><strong>{strings.warning}</strong></p>
          <p>{strings.disclosure}</p>
        </>
      )}
      {!session && !receipt && !saveUnknown && (
        <form onSubmit={start}>
          <label htmlFor="demo-code">{strings.code}</label>
          <input id="demo-code" type="password" autoComplete="off" required maxLength={256}
            value={code} disabled={busy} onChange={event => setCode(event.target.value)} />
          <button disabled={busy}>{strings.start}</button>
        </form>
      )}
      {session && review && !correcting && (
        <div className="visitor-review" aria-live="polite">
          <h3>{strings.review}</h3>
          <dl>
            {fieldNames.map((field, index) => (
              <div key={field}>
                <dt>{strings.fields[index]}</dt>
                <dd>{turn.details[field]}</dd>
              </div>
            ))}
          </dl>
          <div className="visitor-actions">
            <button disabled={busy} onClick={confirm}>{strings.confirm}</button>
            <button disabled={busy} onClick={() => {
              setCorrecting(true)
              setMessage('')
            }}>{strings.correct}</button>
          </div>
        </div>
      )}
      {session && (!review || correcting) && (
        <form onSubmit={send}>
          <p id="visitor-prompt" role="status">{prompt}</p>
          <label htmlFor="visitor-reply">{strings.reply}</label>
          <textarea id="visitor-reply" aria-describedby="visitor-prompt" required maxLength={1000}
            rows={3} value={reply} disabled={busy} onChange={event => setReply(event.target.value)} />
          <button disabled={busy || !reply.trim()}>{strings.send}</button>
        </form>
      )}
      {receipt && (
        <div className="visitor-receipt" role="status">
          <h3>{strings.receipt}</h3>
          <p>{strings.token} <strong>{receipt.token}</strong></p>
          <p>{strings.date} <time dateTime={receipt.booking_date}>{receipt.booking_date}</time></p>
        </div>
      )}
      {busy && <p role="status">{strings.busy}</p>}
      {message && <p role="alert">{strings[message]}</p>}
    </section>
  )
}
