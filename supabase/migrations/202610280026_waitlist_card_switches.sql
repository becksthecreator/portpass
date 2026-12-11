-- What a waitlist card shows (10 Dec 2026, Bex via HQ). A coming-soon
-- programme (0025) shows its name and ages and nothing else. Two switches per
-- programme let a business show only what it has confirmed:
--   waitlist_show_ages: the ages (on by default, as 0025's cards do). Off
--     for a programme whose ages aren't confirmed, since age_min and age_max
--     can't be empty.
--   waitlist_show_schedule: the day, time and place (off by default). On
--     for a programme whose days and time are confirmed (Meridian Futsal).
-- Neither makes a programme registrable: is_public stays the only switch.
alter table public.programs
  add column if not exists waitlist_show_ages boolean not null default true,
  add column if not exists waitlist_show_schedule boolean not null default false;
