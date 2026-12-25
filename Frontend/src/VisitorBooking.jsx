import { useEffect, useRef, useState } from 'react'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
const copy = {
  en: {
    heading: 'Book a token for today',
    warning: 'Demo only. Use a made-up name and address. Do not enter real patient information.',
    disclosure: 'Your browser may send microphone audio to its speech recognition provider. Google Gemini receives your transcribed or typed replies and draft booking details to extract the booking fields.',
    code: 'Demo access code',
    start: 'Start booking',
    initialPrompt: 'Enter a made-up full name, house or street, area or village, and city.',
    correctionPrompt: 'Tell us which detail to change and what to replace it with.',
    reply: 'Your reply',
    send: 'Send reply',
    mic: 'Use microphone',
    cancelMic: 'Cancel microphone',
    listening: 'Listening…',
    micUnsupported: 'Speech recognition is unavailable here. You can type your reply below.',
    micDenied: 'Microphone access was denied. You can type your reply below.',
    micFailed: 'Speech recognition couldn’t capture your reply. Try again or type below.',
    micTooLong: 'The spoken reply is too long. Try a shorter reply or type below.',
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
    disclosure: 'आपका ब्राउज़र माइक्रोफ़ोन की आवाज़ अपनी वाक् पहचान सेवा को भेज सकता है। बुकिंग की जानकारी निकालने के लिए Google Gemini को आपकी बोली से बना टेक्स्ट या लिखा हुआ जवाब और बुकिंग का ड्राफ़्ट भेजा जाता है।',
    code: 'डेमो का कोड',
    start: 'बुकिंग शुरू करें',
    initialPrompt: 'काल्पनिक पूरा नाम, मकान या सड़क, इलाका या गाँव और शहर बताएं।',
    correctionPrompt: 'बताएं कि कौन-सी जानकारी बदलनी है और उसकी जगह क्या होना चाहिए।',
    reply: 'आपका जवाब',
    send: 'जवाब भेजें',
    mic: 'माइक्रोफ़ोन इस्तेमाल करें',
    cancelMic: 'माइक्रोफ़ोन बंद करें',
    listening: 'सुन रहे हैं…',
    micUnsupported: 'यहाँ वाक् पहचान उपलब्ध नहीं है। आप नीचे अपना जवाब लिख सकते हैं।',
    micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। आप नीचे अपना जवाब लिख सकते हैं।',
    micFailed: 'आपका जवाब सुनाई नहीं दिया। फिर कोशिश करें या नीचे लिखें।',
    micTooLong: 'बोला गया जवाब बहुत लंबा है। छोटा जवाब बोलें या नीचे लिखें।',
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
const speechLocales = { en: 'en-IN', hi: 'hi-IN' }
const maxReplyLength = 1000

function speak(text, locale) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance || !text) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new window.SpeechSynthesisUtterance(text)
    utterance.lang = locale
    window.speechSynthesis.speak(utterance)
  } catch {
    // The booking stays usable when the browser cannot speak.
  }
}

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
  const [micMessage, setMicMessage] = useState('')
  const [listening, setListening] = useState(false)
  const activeRecognition = useRef(null)
  const strings = copy[language]
  const locale = speechLocales[language]
  const Recognition = window.isSecureContext && (window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => () => {
    const recognition = activeRecognition.current
    activeRecognition.current = null
    recognition?.abort()
    window.speechSynthesis?.cancel()
  }, [])

  function cancelListening() {
    const recognition = activeRecognition.current
    if (!recognition) return
    activeRecognition.current = null
    setListening(false)
    recognition.abort()
  }

  function listen() {
    if (!Recognition || !session || busy || activeRecognition.current) return
    setMicMessage('')
    try {
      window.speechSynthesis?.cancel()
      const recognition = new Recognition()
      recognition.lang = locale
      recognition.continuous = false
      recognition.interimResults = false
      let receivedReply = false

      function finish(error) {
        if (activeRecognition.current !== recognition) return
        activeRecognition.current = null
        setListening(false)
        if (error) setMicMessage(error)
      }

      recognition.onresult = event => {
        if (activeRecognition.current !== recognition || receivedReply) return
        const result = event.results[event.resultIndex]
        if (!result?.isFinal) return
        const transcript = result[0]?.transcript.trim()
        if (!transcript) return
        receivedReply = true
        const combinedReply = [reply.trimEnd(), transcript].filter(Boolean).join(' ')
        if (combinedReply.length > maxReplyLength) setMicMessage('micTooLong')
        else setReply(combinedReply)
      }
      recognition.onerror = event => finish(
        ['not-allowed', 'service-not-allowed'].includes(event.error) ? 'micDenied' : 'micFailed',
      )
      recognition.onend = () => finish(receivedReply ? '' : 'micFailed')
      activeRecognition.current = recognition
      recognition.start()
      setListening(true)
    } catch (error) {
      activeRecognition.current = null
      setListening(false)
      setMicMessage(error.name === 'NotAllowedError' ? 'micDenied' : 'micFailed')
    }
  }

  function requestError(status) {
    if (status === 401) {
      setSession('')
      setTurn(null)
      setReply('')
      setCorrecting(false)
      setMicMessage('')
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
    setMicMessage('')
    setBusy(true)
    try {
      const { status, data } = await post('/demo/session', { code })
      if (status === 201 && typeof data?.token === 'string') {
        setSession(data.token)
        speak(strings.initialPrompt, locale)
      } else requestError(status)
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
    cancelListening()
    window.speechSynthesis?.cancel()
    setMessage('')
    setMicMessage('')
    setBusy(true)
    try {
      const { status, data } = await post('/voice/turn', { reply, language }, session)
      if (status === 200 && (data?.status === 'review' || data?.status === 'collecting')) {
        setTurn(data)
        setCorrecting(false)
        setReply('')
        const spokenPrompt = data.status === 'review'
          ? [strings.review, ...fieldNames.map((field, index) => `${strings.fields[index]}: ${data.details[field]}`)].join('. ')
          : data.prompt
        speak(spokenPrompt, locale)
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
    window.speechSynthesis?.cancel()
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
        speak(`${strings.receipt}. ${strings.token} ${data.token}.`, locale)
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
              speak(strings.correctionPrompt, locale)
            }}>{strings.correct}</button>
          </div>
        </div>
      )}
      {session && (!review || correcting) && (
        <form onSubmit={send}>
          <p id="visitor-prompt" role="status">{prompt}</p>
          {Recognition ? (
            <button type="button" disabled={busy} onClick={listening ? cancelListening : listen}>
              {listening ? strings.cancelMic : strings.mic}
            </button>
          ) : <p>{strings.micUnsupported}</p>}
          {listening && <p role="status">{strings.listening}</p>}
          {micMessage && <p role="status">{strings[micMessage]}</p>}
          <label htmlFor="visitor-reply">{strings.reply}</label>
          <textarea id="visitor-reply" aria-describedby="visitor-prompt" required maxLength={maxReplyLength}
            rows={3} value={reply} disabled={busy} onChange={event => {
              cancelListening()
              setMicMessage('')
              setReply(event.target.value)
            }} />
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
