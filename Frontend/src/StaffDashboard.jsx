import { useEffect, useRef, useState } from 'react'

const fields = {
  patient_name: 'Name',
  house_or_street: 'House or street',
  area_or_village: 'Area or village',
  city: 'City',
}

async function requestBookings(apiBaseUrl, token, signal, details) {
  const headers = { Authorization: `Bearer ${token}` }
  if (details) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${apiBaseUrl}/staff/bookings`, {
    method: details ? 'POST' : 'GET',
    headers,
    body: details ? JSON.stringify(details) : undefined,
    signal,
    redirect: 'error',
    cache: 'no-store',
  })
  return { status: response.status, data: response.ok ? await response.json() : null }
}

export default function StaffDashboard({ apiBaseUrl, token, onAccessLost }) {
  const [queue, setQueue] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [queueError, setQueueError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const lifetime = useRef(null)

  function accessLost(status) {
    if (status !== 401 && status !== 403) return false
    onAccessLost(status === 401 ? 'expired' : 'denied')
    return true
  }

  async function refresh(signal) {
    setLoading(true)
    setQueueError('')
    try {
      const { status, data } = await requestBookings(apiBaseUrl, token, signal)
      if (signal.aborted || accessLost(status)) return
      if (status !== 200) throw new Error()
      setQueue(data)
      setNeedsRefresh(false)
    } catch {
      if (!signal.aborted) setQueueError('Could not load today’s queue. Try refreshing.')
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    refresh(controller.signal)
    return () => controller.abort()
  }, [apiBaseUrl, token])

  async function save(event) {
    event.preventDefault()
    if (saving || loading || needsRefresh) return
    const form = event.currentTarget
    const details = Object.fromEntries(
      Array.from(new FormData(form), ([key, value]) => [key, value.trim()]),
    )
    if (Object.values(details).some(value => !value)) {
      setSaveError('Fill in all four fields.')
      return
    }
    const { signal } = lifetime.current
    setSaving(true)
    setSaveError('')
    setReceipt(null)
    try {
      const { status, data } = await requestBookings(apiBaseUrl, token, signal, details)
      if (signal.aborted || accessLost(status)) return
      if (status === 422) {
        setSaveError('Enter a name and all three address fields, up to 200 characters each.')
        return
      }
      if (status !== 201) throw new Error()
      setReceipt(data)
      form.reset()
      await refresh(signal)
    } catch {
      if (!signal.aborted) {
        setSaveError('Could not confirm the save. Refresh and check the queue before trying again.')
        setNeedsRefresh(true)
      }
    } finally {
      if (!signal.aborted) setSaving(false)
    }
  }

  return (
    <div className="staff-dashboard">
      <section aria-labelledby="booking-form-title">
        <h2 id="booking-form-title">Add a booking</h2>
        <p>Demo only. Use a made-up name and address.</p>
        <form onSubmit={save}>
          <fieldset disabled={saving}>
            {Object.entries(fields).map(([name, label]) => (
              <label key={name}>
                {label}
                <input name={name} required maxLength={200} autoComplete="off" />
              </label>
            ))}
            <button disabled={loading || needsRefresh} type="submit">
              {saving ? 'Saving…' : 'Save booking'}
            </button>
          </fieldset>
        </form>
        {saveError && <p role="alert">{saveError}</p>}
        {receipt && <p role="status">Booking saved. Token {receipt.token} · {receipt.booking_date}</p>}
      </section>

      <section aria-labelledby="queue-title">
        <div className="queue-heading">
          <h2 id="queue-title">Today’s queue</h2>
          <button disabled={loading || saving} onClick={() => refresh(lifetime.current.signal)}>
            Refresh queue
          </button>
        </div>
        {loading && <p role="status">Loading today’s queue…</p>}
        {queueError && <p role="alert">{queueError}</p>}
        {!queueError && queue && (
          <>
            <p><time dateTime={queue.booking_date}>{queue.booking_date}</time> · Kolkata time</p>
            {queue.bookings.length === 0 ? <p>No bookings yet today.</p> : (
              <ol className="booking-queue">
                {queue.bookings.map(booking => (
                  <li key={booking.token}>
                    <strong>Token {booking.token} · {booking.patient_name}</strong>
                    <span>{booking.house_or_street}, {booking.area_or_village}, {booking.city}</span>
                    <span>{booking.source === 'voice' ? 'Visitor' : 'Staff'}</span>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>
    </div>
  )
}
