import { useRef, useState } from 'react'
import { fieldNames, patientCopy } from './patientCopy'
import { BookingReceipt, BookingReview, postBooking } from './patientBooking'

export default function OnlineBooking({ language }) {
  const strings = patientCopy[language]
  const [details, setDetails] = useState({})
  const [submission, setSubmission] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveUncertain, setSaveUncertain] = useState(false)
  const saving = useRef(false)

  function review(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries(fieldNames.map(field => [field, form.get(field).trim()]))
    if (Object.values(values).some(value => !value || value.length > 200)) {
      setMessage('invalid')
      return
    }
    setDetails(values)
    setSubmission({ details: values, confirmed: true, request_id: crypto.randomUUID() })
    setMessage('')
  }

  async function confirm() {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setMessage('')
    try {
      const { status, data } = await postBooking('/bookings', submission)
      if (status === 201) setReceipt(data)
      else if (status === 422 || status === 413 || status === 415) setMessage('invalid')
      else if (status === 429) setMessage('limited')
      else if (status === 409) {
        setSaveUncertain(false)
        setMessage('conflict')
      } else {
        setSaveUncertain(true)
        setMessage('retry')
      }
    } catch {
      setSaveUncertain(true)
      setMessage('retry')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <main id="main" className="page narrow">
      <h1>{strings.onlineTitle}</h1>
      <p className="lede">{strings.onlineIntro}</p>
      <div className="panel">
        {receipt ? <BookingReceipt receipt={receipt} name={details.patient_name} language={language} /> :
          submission ? (
            <BookingReview details={details} language={language}>
              <button type="button" disabled={busy} onClick={confirm}>{strings.confirm}</button>
              <button type="button" className="secondary" disabled={busy || saveUncertain} onClick={() => {
                setSubmission(null)
                setMessage('')
              }}>{strings.edit}</button>
            </BookingReview>
          ) : (
            <form onSubmit={review} noValidate>
              <h2>{strings.details}</h2>
              {fieldNames.map((field, index) => (
                <label key={field}>
                  {strings.fields[index]}
                  <input name={field} required maxLength={200} autoComplete="off" defaultValue={details[field]} />
                </label>
              ))}
              <button type="submit">{strings.next}</button>
            </form>
          )}
        {busy && <p role="status">{strings.busy}</p>}
        {message && <p className="error" role="alert">{strings[message]}</p>}
      </div>
    </main>
  )
}
