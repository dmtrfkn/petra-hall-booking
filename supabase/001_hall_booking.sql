begin;

create table public.hall_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.hall_bookings (
  table_id text primary key check (table_id in (
    '1', '2', '3', '3.1', '4', '4.1', '5', '6', '6.1', '7', '8', '9',
    '10', '10.1', '11', '12', '12.1', '12.2', '12.3',
    '30', '31', '32', '33', '34', '35', '36'
  )),
  id uuid not null unique default gen_random_uuid(),
  comment text check (char_length(comment) <= 500)
);

alter table public.hall_admins enable row level security;
alter table public.hall_bookings enable row level security;
revoke all on public.hall_admins, public.hall_bookings from public, anon, authenticated;
grant select, delete on public.hall_bookings to authenticated;
grant insert (table_id, comment) on public.hall_bookings to authenticated;

create function public.hall_is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.hall_admins where user_id = auth.uid());
$$;

revoke all on function public.hall_is_admin() from public, anon, authenticated;
grant execute on function public.hall_is_admin() to authenticated;

create policy hall_read on public.hall_bookings
  for select to authenticated using ((select public.hall_is_admin()));
create policy hall_create on public.hall_bookings
  for insert to authenticated with check ((select public.hall_is_admin()));
create policy hall_cancel on public.hall_bookings
  for delete to authenticated using ((select public.hall_is_admin()));

create function public.hall_list_bookings()
returns setof public.hall_bookings
language plpgsql stable security invoker
set search_path = ''
as $$
begin
  if not public.hall_is_admin() then
    raise insufficient_privilege using message = 'Hall admin access required';
  end if;
  return query select * from public.hall_bookings;
end;
$$;

revoke all on function public.hall_list_bookings() from public, anon, authenticated;
grant execute on function public.hall_list_bookings() to authenticated;

commit;
