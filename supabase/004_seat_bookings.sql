begin;

alter table public.hall_bookings
  drop constraint hall_bookings_table_id_allowed,
  add constraint hall_bookings_table_id_allowed check (table_id in (
    '1', '2', '3', '3.1', '4', '4.1', '5', '6', '6.1', '7', '8', '9',
    '10', '10.1', '11', '12', '12.1', '12.2', '12.3',
    '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'
  ));

alter table public.hall_bookings
  add column seat_no smallint not null default 0,
  drop constraint hall_bookings_pkey,
  add primary key (table_id, seat_no);

create function public.hall_check_seat_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  seat_count smallint;
begin
  seat_count := case
    when new.table_id in ('1', '2') then 4
    when new.table_id in (
      '3', '3.1', '4', '4.1', '5', '6', '6.1', '7', '8', '9',
      '10', '10.1', '12', '12.1', '12.2', '12.3'
    ) then 2
    when new.table_id ~ '^(3[0-9]|4[0-4])$' then 0
  end;
  if seat_count is null or new.seat_no not between 0 and seat_count then
    raise check_violation using message = 'Seat does not exist';
  end if;

  perform pg_advisory_xact_lock(1095042128, hashtext(new.table_id));
  if exists (
    select 1 from public.hall_bookings
    where table_id = new.table_id and (seat_no = 0 or new.seat_no = 0)
  ) then
    raise unique_violation using message = 'Table or seat already booked';
  end if;
  return new;
end;
$$;

revoke all on function public.hall_check_seat_booking() from public, anon, authenticated;
create trigger hall_check_seat_booking
before insert on public.hall_bookings
for each row execute function public.hall_check_seat_booking();

create function public.hall_link_book_seat(link_key text, target_table text, target_seat smallint, note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.hall_require_link(link_key);
  if target_seat is null or target_seat <= 0 then
    raise check_violation using message = 'Seat number is required';
  end if;
  insert into public.hall_bookings (table_id, seat_no, comment)
  values (target_table, target_seat, nullif(btrim(note), ''));
end;
$$;

revoke all on function public.hall_link_book_seat(text, text, smallint, text) from public, anon, authenticated;
grant execute on function public.hall_link_book_seat(text, text, smallint, text) to anon;

commit;
