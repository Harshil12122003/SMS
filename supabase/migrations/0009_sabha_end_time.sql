-- Add sabha_end_time to mandal_settings and end_time to sabha_events
ALTER TABLE public.mandal_settings
  ADD COLUMN IF NOT EXISTS sabha_end_time TIME NOT NULL DEFAULT '19:00:00';

ALTER TABLE public.sabha_events
  ADD COLUMN IF NOT EXISTS end_time TIME;

UPDATE public.sabha_events
SET end_time = (start_time + INTERVAL '2 hours')::TIME
WHERE end_time IS NULL;
