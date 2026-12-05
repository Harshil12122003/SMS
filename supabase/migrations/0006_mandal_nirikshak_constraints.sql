-- 0006_mandal_nirikshak_constraints.sql
-- Prevents duplicate active (non-cancelled) Sabha events for the same Mandal and date.

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_sabha_per_date
  ON public.sabha_events(mandal_id, sabha_date)
  WHERE status <> 'CANCELLED';
