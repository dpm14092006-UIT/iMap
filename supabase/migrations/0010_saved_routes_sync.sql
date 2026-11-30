-- Đồng bộ "Tuyến đường đã lưu" theo tài khoản. Dùng lại bảng saved_routes (0001); RLS chỉ-của-mình đã có ở 0002.
-- Web nhận biết "cùng một tuyến" giữa các thiết bị bằng route_key (xem savedRouteKey.ts), không dùng id.

begin;

alter table public.saved_routes
  add column if not exists route_key text,
  add column if not exists kind text not null default 'route',
  add column if not exists objective text not null default 'time',
  add column if not exists avoid_ferry boolean not null default false,
  add column if not exists saved_at timestamptz not null default now();

-- `not valid`: không quét lại dòng cũ (nếu có) nhưng mọi lần ghi mới đều phải đạt.
alter table public.saved_routes drop constraint if exists saved_routes_sync_shape;
alter table public.saved_routes add constraint saved_routes_sync_shape check (
  kind in ('route', 'multi')
  and objective in ('time', 'distance')
  and char_length(title) between 1 and 300
  and (route_key is null or char_length(route_key) between 1 and 2000)
  and case
    when jsonb_typeof(waypoints) = 'array' then jsonb_array_length(waypoints) between 2 and 50
    else false
  end
  and octet_length(waypoints::text) <= 65536
) not valid;

-- Mỗi tài khoản chỉ có một bản cho một tuyến; đây cũng là đích của upsert (on conflict).
create unique index if not exists uq_saved_routes_user_key
  on public.saved_routes (user_id, route_key);

-- Chặn một tài khoản ghi vô hạn: tối đa 100 tuyến. Ghi đè tuyến đã có thì không tính thêm.
create or replace function public.enforce_saved_route_limit()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if not exists (
    select 1 from public.saved_routes
    where user_id = new.user_id and route_key = new.route_key
  ) and (
    select count(*) from public.saved_routes where user_id = new.user_id
  ) >= 100 then
    raise exception using errcode = 'P0001', message = 'SAVED_ROUTE_LIMIT';
  end if;
  return new;
end;
$function$;

drop trigger if exists saved_routes_limit on public.saved_routes;
create trigger saved_routes_limit
  before insert on public.saved_routes
  for each row execute function public.enforce_saved_route_limit();

commit;

notify pgrst, 'reload schema';
