-- Eight default desks. Rename them from the dashboard or the Table Editor.
insert into public.employees (name, desk_number)
select 'Employee ' || n, n from generate_series(1, 8) as n
on conflict (desk_number) do nothing;
