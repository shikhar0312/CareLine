import { useEffect, useRef, useState } from 'react'

import { fieldNames, locales } from './patientCopy'
import { BookingReceipt, BookingReview, postBooking } from './patientBooking'
const copy = {
  en: {
    heading: 'Book a token for today',
    disclosure: 'Your browser may send microphone audio to its speech recognition provider. Google Gemini receives your transcribed or typed replies and draft booking details to extract the booking fields.',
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
    expired: 'Your voice session expired. Send your name and full address again.',
    invalid: 'Enter a reply of up to 1,000 characters.',
    limited: 'Too many requests. Wait a minute and try again.',
    unavailable: 'Booking is temporarily unavailable. Try again.',
    unknownSave: 'The save could not be confirmed. Check with staff before trying again.',
  },
  hi: {
    heading: 'आज का टोकन बुक करें',
    disclosure: 'आपका ब्राउज़र माइक्रोफ़ोन की आवाज़ अपनी वाक् पहचान सेवा को भेज सकता है। बुकिंग की जानकारी निकालने के लिए Google Gemini को आपकी बोली से बना टेक्स्ट या लिखा हुआ जवाब और बुकिंग का ड्राफ़्ट भेजा जाता है।',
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
    expired: 'वॉइस सत्र समाप्त हो गया है। अपना नाम और पूरा पता फिर से भेजें।',
    invalid: 'अधिकतम 1,000 अक्षरों में जवाब लिखें।',
    limited: 'बहुत ज़्यादा अनुरोध भेजे गए हैं। एक मिनट बाद फिर कोशिश करें।',
    unavailable: 'बुकिंग अभी उपलब्ध नहीं है। फिर से कोशिश करें।',
    unknownSave: 'बुकिंग की पुष्टि नहीं हो सकी। दोबारा कोशिश करने से पहले स्टाफ़ से पूछें।',
  },
}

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

export default function VisitorBooking({ language }) {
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
  const requesting = useRef(false)
  const strings = copy[language]
  const locale = locales[language]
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
    if (!Recognition || busy || activeRecognition.current) return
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
      setCorrecting(false)
      setMessage('expired')
    } else if (status === 429) {
      setMessage('limited')
    } else if (status === 413 || status === 415 || status === 422) {
      setMessage('invalid')
    } else {
      setMessage('unavailable')
    }
  }

  async function send(event) {
    event.preventDefault()
    if (!reply.trim() || requesting.current) return
    requesting.current = true
    cancelListening()
    window.speechSynthesis?.cancel()
    setMessage('')
    setMicMessage('')
    setBusy(true)
    try {
      let token = session
      if (!token) {
        const started = await postBooking('/voice/session', {})
        if (started.status !== 201) {
          requestError(started.status)
          return
        }
        token = started.data.token
        setSession(token)
      }
      const { status, data } = await postBooking('/voice/turn', { reply, language }, token)
      if (status === 200 && (data?.status === 'review' || data?.status === 'collecting')) {
        setTurn({ ...data, language })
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
      requesting.current = false
      setBusy(false)
    }
  }

  async function confirm() {
    if (requesting.current) return
    requesting.current = true
    window.speechSynthesis?.cancel()
    setMessage('')
    setBusy(true)
    try {
      const { status, data } = await postBooking('/voice/bookings', {
        confirmed: true,
        review_id: turn.review_id,
      }, session)
      if (status === 201 && Number.isInteger(data?.token) && data.token > 0 && data.booking_date) {
        setReceipt({ ...data, name: turn.details.patient_name })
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
      requesting.current = false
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
  const prompt = correcting ? strings.correctionPrompt :
    (turn?.language === language && turn?.prompt) || strings.initialPrompt

  return (
    <main id="main" className="page narrow">
      <h1>{strings.heading}</h1>
      <p className="disclosure">{strings.disclosure}</p>
      <section className="panel visitor-booking">
        {review && !correcting && (
          <BookingReview details={turn.details} language={language}>
            <button type="button" disabled={busy} onClick={confirm}>{strings.confirm}</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => {
              setCorrecting(true)
              setMessage('')
              speak(strings.correctionPrompt, locale)
            }}>{strings.correct}</button>
          </BookingReview>
        )}
        {!receipt && !saveUnknown && (!review || correcting) && (
        <form onSubmit={send}>
          <p id="visitor-prompt" role="status">{prompt}</p>
          {Recognition ? (
            <button type="button" className="secondary" disabled={busy} onClick={listening ? cancelListening : listen}>
              {listening ? strings.cancelMic : strings.mic}
            </button>
          ) : <p>{strings.micUnsupported}</p>}
          {listening && <p role="status">{strings.listening}</p>}
          {micMessage && <p role="status">{strings[micMessage]}</p>}
          <label htmlFor="visitor-reply">{strings.reply}</label>
          <textarea id="visitor-reply" autoFocus={correcting} aria-describedby="visitor-prompt" required maxLength={maxReplyLength}
            rows={3} value={reply} disabled={busy} onChange={event => {
              cancelListening()
              setMicMessage('')
              setReply(event.target.value)
            }} />
          <button disabled={busy || !reply.trim()}>{strings.send}</button>
        </form>
      )}
        {receipt && <BookingReceipt receipt={receipt} name={receipt.name} language={language} />}
        {busy && <p role="status">{strings.busy}</p>}
        {message && <p className="error" role="alert">{strings[message]}</p>}
      </section>
    </main>
  )
}
