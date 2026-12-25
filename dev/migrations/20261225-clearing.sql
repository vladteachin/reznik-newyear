-- Дополнение для поляны. Существующие попытки, задания и сессии не меняются.
begin;
create table if not exists public.ny_trees (
  sid uuid not null references public.ny_students(sid) on delete cascade,
  grp text not null check (grp ~ '^[1-6]$'),
  level text not null check (level in ('easy','mid','hard')),
  design jsonb not null check (jsonb_typeof(design)='object' and octet_length(design::text)<=4096),
  changed_at timestamptz not null default now(),
  primary key (sid,level)
);
alter table public.ny_trees enable row level security;
revoke all on public.ny_trees from public;
create index if not exists ny_trees_recent on public.ny_trees(changed_at);

create or replace function public.ny_tree_save(p_key text,p_sid uuid,p_group text,p_level text,p_design jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform public.ny_guard(p_key);
  if not exists(select 1 from public.ny_students where sid=p_sid and grp=p_group)
    then raise exception 'unknown student'; end if;
  insert into public.ny_trees(sid,grp,level,design) values (p_sid,p_group,p_level,p_design)
    on conflict (sid,level) do update set grp=excluded.grp, design=excluded.design, changed_at=now();
  return jsonb_build_object('saved',true);
end $$;

-- Только сервер преподавателя может передать пустой фильтр. Ученический API
-- подставляет группу из подписанного допуска. Показываем деревья за последние сутки.
create or replace function public.ny_clearing(p_key text,p_group text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform public.ny_guard(p_key);
  if p_group is null or (p_group<>'' and p_group !~ '^[1-6]$') then raise exception 'bad group'; end if;
  return (
    with recent as (
      select f.sid,f.level,f.grp,f.design,f.changed_at,s.name
      from public.ny_trees f join public.ny_students s on s.sid=f.sid and s.grp=f.grp
      where (p_group='' or f.grp=p_group) and f.changed_at>now()-interval '24 hours'
    ), wins as (
      select distinct a.sid,t.id,t.level,t.pos,t.num
      from public.ny_attempts a join public.ny_tasks t on t.id=a.task
      where a.ok and a.sid in (select sid from recent)
    ), scored as (
      select r.*, (select count(*) from wins w where w.sid=r.sid and w.level=r.level and w.pos between 0 and 6) as earned
      from recent r
    ), display as (
      -- При смене уровня не заменяем уже наряженную ёлку на пустую.
      select distinct on (grp,lower(replace(name,'ё','е'))) * from scored
      order by grp,lower(replace(name,'ё','е')),earned desc,changed_at desc,sid,level
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'name',split_part(d.name,' ',1)||case when split_part(d.name,' ',2) in ('','—') then '' else ' '||split_part(d.name,' ',2) end,
      'solved',coalesce((select jsonb_agg(w.num order by w.pos/7,substring(w.num from '^[0-9]+')::int,w.num)
          from wins w where w.sid=d.sid),'[]'::jsonb),
      'rank',d.earned,'design',d.design
    ) order by d.name,d.grp),'[]'::jsonb) from display d
  );
end $$;

revoke all on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on public.ny_trees from %I',role_name);
      execute format('revoke all on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text) to anon;
  end if;
end $$;
commit;
