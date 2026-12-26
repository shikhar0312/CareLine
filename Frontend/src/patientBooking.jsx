import { useEffect, useRef } from 'react'
import { fieldNames, formatBookingDate, patientCopy } from './patientCopy'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')

export async function postBooking(path, payload, token) {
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

export function BookingReview({ details, language, children }) {
  const strings = patientCopy[language]
  const heading = useRef(null)
  useEffect(() => heading.current.focus(), [])
  return (
    <section className="visitor-review" aria-labelledby="review-title">
      <h2 id="review-title" ref={heading} tabIndex={-1}>{strings.review}</h2>
      <dl>
        {fieldNames.map((field, index) => (
          <div key={field}>
            <dt>{strings.fields[index]}</dt>
            <dd>{details[field]}</dd>
          </div>
        ))}
      </dl>
      <div className="visitor-actions">{children}</div>
    </section>
  )
}

export function BookingReceipt({ receipt, name, language }) {
  const strings = patientCopy[language]
  const heading = useRef(null)
  useEffect(() => heading.current.focus(), [])
  return (
    <section className="booking-receipt" aria-labelledby="receipt-title">
      <h2 id="receipt-title" ref={heading} tabIndex={-1}>{strings.receipt}</h2>
      <p className="token"><span>{strings.token}</span><strong>{receipt.token}</strong></p>
      <dl>
        <div><dt>{strings.fields[0]}</dt><dd>{name}</dd></div>
        <div>
          <dt>{strings.date}</dt>
          <dd><time dateTime={receipt.booking_date}>{formatBookingDate(receipt.booking_date, language)}</time></dd>
        </div>
      </dl>
      <button className="secondary" type="button" onClick={() => window.print()}>{strings.print}</button>
    </section>
  )
}
