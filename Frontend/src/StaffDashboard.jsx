import { useCallback, useEffect, useRef, useState } from 'react'

const fields = {
  patient_name: 'Name',
  house_or_street: 'House or street',
  area_or_village: 'Area or village',
  city: 'City',
}

async function requestBookings(apiBaseUrl, token, signal, details) {
  const headers = { Authorization: `Bearer ${token}` }
  if (details) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${apiBaseUrl}${details ? '/staff/bookings' : '/staff/dashboard'}`, {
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
  const [search, setSearch] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [queueError, setQueueError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const lifetime = useRef(null)

  const accessLost = useCallback(status => {
    if (status !== 401 && status !== 403) return false
    onAccessLost(status === 401 ? 'expired' : 'denied')
    return true
  }, [onAccessLost])

  const refresh = useCallback(async signal => {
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
  }, [accessLost, apiBaseUrl, token])

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])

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

  const sources = { online: 'Online', voice: 'Voice', dashboard: 'Staff' }
  const query = search.trim().toLowerCase()
  const matches = queue?.bookings.filter(booking => [
    booking.token, booking.patient_name, booking.house_or_street,
    booking.area_or_village, booking.city, sources[booking.source],
  ].some(value => String(value).toLowerCase().includes(query)))
  const timeFormat = new Intl.DateTimeFormat('en-IN', {
    timeStyle: 'short', timeZone: 'Asia/Kolkata',
  })

  return (
    <div className="staff-dashboard">
      <section className="panel" aria-labelledby="queue-title">
        <div className="queue-heading">
          <h2 id="queue-title">Today’s bookings</h2>
          <button className="secondary" disabled={loading || saving} onClick={() => refresh(lifetime.current.signal)}>
            Refresh queue
          </button>
        </div>
        {loading && <p role="status">Loading today’s bookings…</p>}
        {queueError && <p className="error" role="alert">{queueError}</p>}
        {!loading && !queueError && queue && (
          <>
            <p><time dateTime={queue.booking_date}>{queue.booking_date}</time> · Kolkata time</p>
            {queue.bookings.length > 0 && (
              <label className="queue-search">
                Search bookings
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
            )}
            <div aria-live="polite">
              {queue.bookings.length === 0 ? <p>No bookings yet today.</p> :
                matches.length === 0 ? <p>No bookings match your search.</p> : (
                  <ul className="booking-queue">
                    {matches.map(booking => (
                      <li key={booking.token}>
                        <strong>Token {booking.token}</strong>
                        <div><strong>{booking.patient_name}</strong><br />
                          {booking.house_or_street}, {booking.area_or_village}, {booking.city}</div>
                        <time dateTime={booking.created_at}>{timeFormat.format(new Date(booking.created_at))}</time>
                        <span>{sources[booking.source]}</span>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="booking-form-title">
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

    </div>
  )
}
