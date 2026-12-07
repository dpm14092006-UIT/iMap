-- Báo biển sai hoặc đã gỡ. Không xóa dữ liệu: người báo không còn thấy biển đó, và khi đủ 2 người
-- khác nhau cùng báo thì biển bị ẩn với mọi người. Khôi phục bằng cách xóa dòng trong traffic_sign_reports.
begin;

create table if not exists public.traffic_sign_reports (
  sign_id uuid not null references public.traffic_signs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sign_id, user_id)
);
create index if not exists idx_traffic_sign_reports_user_created
  on public.traffic_sign_reports (user_id, created_at desc);
alter table public.traffic_sign_reports enable row level security;
revoke all on public.traffic_sign_reports from public, anon, authenticated;

create or replace function public.report_traffic_sign(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if not exists (select 1 from public.traffic_signs as sign where sign.id = p_id) then
    raise exception using errcode = 'P0002', message = 'Traffic sign not found';
  end if;
  -- Tuần tự hóa theo người dùng để giới hạn số lần báo không bị vượt khi gửi đồng thời.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('traffic_sign_reports:' || v_user_id::text));
  if (
    select pg_catalog.count(*) from public.traffic_sign_reports as report
    where report.user_id = v_user_id and report.created_at > pg_catalog.now() - interval '1 hour'
  ) >= 20 then
    raise exception using errcode = 'P0001', message = 'TRAFFIC_SIGN_RATE_LIMIT';
  end if;
  insert into public.traffic_sign_reports (sign_id, user_id)
  values (p_id, v_user_id)
  on conflict (sign_id, user_id) do nothing;
end;
$function$;
revoke all on function public.report_traffic_sign(uuid) from public, anon;
grant execute on function public.report_traffic_sign(uuid) to authenticated;

-- Như migration 0012, thêm điều kiện ẩn biển đã bị báo.
create or replace function public.get_traffic_signs_along_route(p_line text)
returns table (
  id uuid, label text, category text, lat double precision, lng double precision,
  heading_deg double precision, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_line extensions.geography;
begin
  -- Tài khoản ẩn danh của Supabase cũng mang role authenticated nên phải chặn riêng.
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_line is null or pg_catalog.length(p_line) > 100000 then
    raise exception using errcode = '22023', message = 'Invalid route';
  end if;
  v_line := extensions.st_setsrid(extensions.st_geomfromgeojson(p_line), 4326)::extensions.geography;

  return query
  select sign.id, sign.label, sign.category,
    extensions.st_y(sign.geom::extensions.geometry),
    extensions.st_x(sign.geom::extensions.geometry),
    sign.heading_deg, sign.created_at
  from public.traffic_signs as sign
  where extensions.st_dwithin(sign.geom, v_line, 60)
    and not exists (
      select 1 from public.traffic_sign_reports as mine
      where mine.sign_id = sign.id and mine.user_id = auth.uid()
    )
    and (
      select pg_catalog.count(*) from public.traffic_sign_reports as report
      where report.sign_id = sign.id
    ) < 2
  order by sign.created_at desc
  limit 500;
end;
$function$;

notify pgrst, 'reload schema';
commit;
