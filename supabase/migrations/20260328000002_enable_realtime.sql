-- Enable Realtime for core tables
BEGIN;
  -- Check if the publication 'supabase_realtime' exists, create if not
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
      CREATE PUBLICATION supabase_realtime;
    END IF;
  END $$;

  -- Add tables to the publication
  -- We use a DO block to avoid errors if they are already added
  DO $$
  BEGIN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE loans;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
    
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE payments;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;

    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
    
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE connections;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END $$;
COMMIT;
