begin;

create table public.hall_link_access (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$')
);
alter table public.hall_link_access enable row level security;
revoke all on public.hall_link_access from public, anon, authenticated;

create function public.hall_require_link(link_key text)
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if link_key is null or not exists (
    select 1 from public.hall_link_access
    where token_hash = encode(sha256(convert_to(link_key, 'UTF8')), 'hex')
  ) then
    raise insufficient_privilege using message = 'Hall access link required';
  end if;
end;
$$;

create function public.hall_link_list(link_key text)
returns setof public.hall_bookings
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.hall_require_link(link_key);
  return query select * from public.hall_bookings;
end;
$$;

create function public.hall_link_book(link_key text, target_table text, note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.hall_require_link(link_key);
  insert into public.hall_bookings (table_id, comment) values (target_table, nullif(btrim(note), ''));
end;
$$;

create function public.hall_link_cancel(link_key text, target_table text, booking_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.hall_require_link(link_key);
  delete from public.hall_bookings where table_id = target_table and id = booking_id;
  return found;
end;
$$;

revoke all on function public.hall_require_link(text) from public, anon, authenticated;
revoke all on function public.hall_link_list(text), public.hall_link_book(text, text, text),
  public.hall_link_cancel(text, text, uuid) from public, anon, authenticated;
grant execute on function public.hall_link_list(text), public.hall_link_book(text, text, text),
  public.hall_link_cancel(text, text, uuid) to anon;

commit;
