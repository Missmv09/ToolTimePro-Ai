-- Same statement as database/migrations/057_jenny_action_amount.sql, which was
-- applied to production by hand on Dec 24 and recorded there under this
-- version. `supabase db push` refuses to run while production lists a version
-- that has no local file, so the file has to exist here too. Idempotent.
ALTER TABLE jenny_action_log
  ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);
