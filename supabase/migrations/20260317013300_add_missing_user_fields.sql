-- Migration to add profile fields and notification settings
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS avatar_url text,
ADD COLUMN IF NOT EXISTS notification_settings jsonb DEFAULT '{
  "payment_alerts": true,
  "borrower_alerts": true,
  "due_date_alerts": true,
  "system_alerts": true
}'::jsonb;

-- Update existing users to have default notification settings
UPDATE public.users 
SET notification_settings = '{
  "payment_alerts": true,
  "borrower_alerts": true,
  "due_date_alerts": true,
  "system_alerts": true
}'::jsonb
WHERE notification_settings IS NULL;
