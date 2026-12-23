# CareLine project instructions

CareLine is a web-only hospital booking demo using made-up data. Visitors book by speaking Hindi or English, with text input available when speech recognition fails or is unsupported. Staff sign in with Google to view and add same-day bookings. Both flows share the hospital's daily `Asia/Kolkata` token queue.

## Layout and stack

- `Frontend/` will contain React with Vite, browser speech recognition and synthesis, and the staff dashboard.
- `Backend/` will contain FastAPI (Python), the Gemini free-tier integration, and booking and access checks.
- `supabase/migrations/` will contain versioned Postgres changes. Supabase Free provides Postgres and Auth with Google sign-in.
- `Context/Architecture.md` defines the design. `Context/progress.md` tracks the build and verification.
- `.env.example` lists configuration names. Put local values in ignored `.env` files.

## Working rules

- Read `Context/Architecture.md` and `Context/progress.md` before any task.
- Do one task at a time. Show the plan and wait for the owner's approval before starting.
- Run and test after each task, record the results in `Context/progress.md`, and update `Context/Architecture.md` when the design changes.
- Use free tools and free tiers. Ask before adding a paid service or a new major dependency.
- Keep secret keys out of code and the frontend. Use the backend environment for secrets, including the demo access code.
- Make database schema, function, and policy changes through migration files. Enable Row Level Security on every project table.
- Only emails in the `staff` table can access the dashboard. The owner manages that list in Supabase.
- Use only made-up patient data. Warn visitors before starting the mic, and verify the demo access code on the backend before allowing voice bookings or their text fallback.
- Rate-limit the voice booking endpoint. Keep audio and transcripts out of storage and logs.
- Have Gemini extract booking details and ask for missing fields. Validate on the backend and require the visitor to confirm the name and full address before saving. Announce a token only after the database returns it.

## Run and test

- Frontend setup and development server — TODO.
- Backend setup and development server — TODO.
- Supabase configuration and migrations — TODO.
- Automated tests and demo smoke test — TODO.
