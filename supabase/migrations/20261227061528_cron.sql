-- Server-side offline detection: worst case is 60 s timeout + 10 s schedule.
create extension if not exists pg_cron;

select cron.schedule('cvo-expire-stale-devices', '10 seconds',
  $$select public.expire_stale_devices()$$);

-- pg_cron keeps one history row per run; trim it daily.
select cron.schedule('cvo-trim-cron-history', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 day'$$);
