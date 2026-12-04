# Contact rules, part 1: one phone per account, tidy emails (4 Dec 2026)

Bex approved the contact rules on 4 Dec, through HQ. This PR covers part 1: one phone per account, and tidy emails. Part 2, the opt-in for offers and news, follows in its own PR.

## What changed

* **One phone number per account.**
  * `profiles.phone_e164` is unique where it is set (`profiles_phone_e164_unique`).
  * Sign-up checks the number before a code is sent. If another account has it, sign-up answers 409 with: "That number is already on another PortPass account. Sign in to that account or use another number." Someone asking again for their own account (same email) is not refused.
  * A sign-in never fails over it: if the number turns out to be taken, it is left off the new account (`lib/auth/bootstrap.ts`).
  * Only accounts are covered. `people`, `registrations` and booking contacts keep shared family numbers.
* **Emails trimmed and lower-cased.**
  * Seven write paths stored emails trimmed but not lower-cased. They now lower-case them: the wedding leads form, the interest form, the drop waitlist, shop reservations, Admin → Futprep owner, the Messages log recipient, and Scout leads.
  * Belt and braces: a database trigger (`lowercase_email_columns`) trims and lower-cases every email column on insert and update, in all 17 tables that store one.
  * Live data was checked read-only on 4 Dec. Every stored email is already trimmed and lower-case, including Supabase's own, so nothing is rewritten.
* **Google sign-in.**
  * Our code keys the profile on the Supabase user id, so it cannot make a second profile for the same email.
  * Supabase links a Google sign-in to the existing user with the same verified email. Google emails are verified, so the person lands on the account they already have.
  * The `people` row is found by user, then by email, and linked.
  * Nobody has signed in with Google on live yet (0 Google identities), so this is from the code and Supabase's documented behaviour, not from a live case. The read-only checks found no email on two users and no case duplicates.

## Migration

`supabase/migrations/202610280019_one_phone_per_account_and_lowercase_emails.sql`:

* It first checks for accounts that share a number. If there are any, it stops with a plain message and changes nothing.
* The trigger is added only to tables that exist.
* Not applied live. It needs Bex's OK.

**Before it can be applied live**, one number is on two accounts. By profile (`user_id`) only:

* `f4adcfeb-9ca4-4b72-9ec6-9db66463b1c9` (the older one)
* `0b415c68-4cd0-4a7b-ae11-16456231295e`

Bex decides which keeps the number. To clear it from the other, replace the id and run:

```sql
update public.profiles set phone_e164 = null where user_id = '<the account that gives it up>';
```

## Tests

* `db/oneAccountContact.integration.test.ts` (new) covers:
  * the database refuses a second account with the same number;
  * `phoneTakenBy` ignores the account's own user and email;
  * a sign-in with a taken number still works and leaves the number off;
  * sign-up answers 409 with the message and makes no user;
  * `people` can share a number;
  * the trigger lower-cases on insert and update.
* `db/memberPerks.integration.test.ts`: each TEST user now gets its own TEST number (242-555-0150 and up).
* `npm test`: 140 files and 1225 tests pass locally. `tsc` is clean. The integration tests run in CI.

No env vars. No screens changed: the new message appears in the existing sign-up error line.
