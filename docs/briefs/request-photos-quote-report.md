# Photos on a booking request, and the owner's quote: report

**Branch:** `feat/request-photos-quote`
**Date:** 29 Nov 2026
**Context:** New clients, job 1 of 7. Bex said go on 29 Nov (via HQ). It's first for Pro Green & Clean.

## What it does
- **The customer's request**
  - On any priced offering's "Request to book" form, the customer can add up to 5 photos of the job.
  - The form doesn't offer photos on an offering for under-18s.
  - Each photo is made smaller on the phone first. Then it's re-made on the server by `lib/imageProcess.ts`: a JPEG of at most 2048 px, with where, when and on which device it was taken stripped out.
  - Photos go into the private `request-photos` bucket.
  - A photo that doesn't arrive can be added again from the customer's request page.
- **The owner's side**
  - The owner sees the photos on Bookings, through links that work for 10 minutes.
  - "Send a quote" takes a price (BSD), a day, an optional time and a note.
  - The customer is emailed a link to accept or decline.
  - Sending another quote before the customer answers replaces the first.
- **The customer's answer**
  - **Accept:** the booking is confirmed at the quoted price and day. The customer gets the usual confirmation email, and the owners are emailed. "Request payment" then starts from one line at the quoted price.
  - **Decline:** the request is closed as cancelled by the customer, and the owners are emailed.
  - The answer names the quote it was given for, so a page left open on an older quote can't accept a newer one.
- **Re-opening a request** clears its quote.
- **Photo retention:** the daily job removes photos 90 days after a request is done, declined or cancelled.
- **Rules held:**
  - Nothing is charged. Cash and bank transfer, as before.
  - No card wording.
  - No WhatsApp sending.

## Changed files
- **Migration:** `supabase/migrations/202610280012_booking_photos_and_quotes.sql`
  - The `request-photos` bucket: private, 5 MB, JPEG only.
  - The `booking_request_photos` table: RLS on, no browser grants.
  - A guard trigger: at most 5 photos, only while the request is new, only under the request's own business and folder. Photos can't be updated.
  - Quote columns on `booking_requests`, with checks that a quote is whole and that an answer has a quote.
- **Rules:** `lib/bookings/quote.ts`, tested in `lib/bookings/quote.test.ts`.
- **Data:**
  - `db/bookingPhotos.ts`: store, list with signed links, prune.
  - `db/bookingRequests.ts`: `sendQuote`, `answerQuoteByCustomer`, `getBookingByToken`, the quote on every request, and reopen clears the quote.
- **Routes:**
  - `app/api/bookings/[token]/photos/route.ts` (customer, by link).
  - `app/api/bookings/[token]/route.ts`: accept or decline the quote.
  - `app/api/business/orgs/[id]/bookings/[bookingId]/quote/route.ts` (team, `org_staff`).
- **Screens:**
  - `app/_components/bookings/RequestPhotos.tsx`, `SendQuote.tsx`, `BookingRequestForm.tsx`, `views.tsx`, `bookings.css`.
  - `app/booking/[token]/page.tsx` and `AnswerQuote.tsx`.
  - `app/business/[slug]/bookings/page.tsx`.
- **Emails:** `lib/bookings/email.ts` and `send.ts`. The quote goes to the customer; the answer goes to the owners.
- **Daily job:** `app/api/cron/daily/route.ts` prunes request photos.
- **Tests:**
  - `db/bookingQuotes.integration.test.ts`.
  - `tests/rls.integration.test.ts` now lists the new table as owner-only.

## Env vars
None.

## Tests run
- **Unit tests** (`npx vitest run`): all pass except `lib/imageProcess.test.ts`. That file can't load `sharp` on this Windows machine (Application Control); CI runs it.
- **Type check** (`npx tsc --noEmit`): clean.
- **Integration tests** (`db/bookingQuotes.integration.test.ts`): these run in CI on the local stack.

## Screenshots
I couldn't take 375px screenshots on this machine. They come from the CI screenshot workflows once the migration is applied.

## Not done, follow-ups
- Photos of a request whose business is deleted outright stay in the bucket. The rows go by cascade, but the files don't.
- There's no "remove a photo" button for the customer yet.
