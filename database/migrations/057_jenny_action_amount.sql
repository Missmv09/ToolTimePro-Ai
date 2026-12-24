-- Migration 057: dollar impact on Jenny's action log
--
-- The autopilot briefing (dashboard home) leads with "Jenny handled N things."
-- This adds the number that makes that feel like money: a per-action dollar
-- amount, summed into "collected $X · booked $Y" in the briefing. Nullable —
-- most action types carry no dollar figure, and that's fine (they just don't
-- contribute to the total). Populated today by the overdue-invoice reminder
-- (the invoice balance chased); other sources can set it as they gain a value.

ALTER TABLE jenny_action_log
  ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);
