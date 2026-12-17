begin;
alter table public.hall_bookings add constraint hall_bookings_table_id_allowed check (table_id in (
  '1', '2', '3', '3.1', '4', '4.1', '5', '6', '6.1', '7', '8', '9',
  '10', '10.1', '11', '12', '12.1', '12.2', '12.3',
  '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43'
));
alter table public.hall_bookings drop constraint hall_bookings_table_id_check;
commit;
