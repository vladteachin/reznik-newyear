-- Поляны восьми групп. Применяется после миграции урока, в том числе поверх старой поляны.
begin;
create table if not exists public.ny_trees (
  sid uuid not null references public.ny_students(sid) on delete cascade,
  grp text not null,
  level text not null,
  design jsonb not null check (jsonb_typeof(design)='object' and octet_length(design::text)<=4096),
  changed_at timestamptz not null default now(),
  primary key (sid,level)
);
alter table public.ny_trees drop constraint if exists ny_trees_grp_check,
  drop constraint if exists ny_trees_level_check;
alter table public.ny_trees add constraint ny_trees_grp_check check (grp ~ '^[1-8]$'),
  add constraint ny_trees_level_check check (
    level in ('easy','mid','hard') or
    level=case when grp in ('7','8') then 'lesson-'||grp else 'lesson-1' end
  );
alter table public.ny_trees enable row level security;
revoke all on public.ny_trees from public;
create index if not exists ny_trees_recent on public.ny_trees(changed_at);

-- Проверка версии без чтения сведений об учениках.
create or replace function public.ny_clearing_ready(p_key text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform public.ny_guard(p_key);
  return to_regprocedure('public.ny_exam_ready(text,text,text[])') is not null;
end $$;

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

-- Даже из кабинета преподавателя можно запросить только одну конкретную группу.
create or replace function public.ny_clearing(p_key text,p_group text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  lesson text:=case when p_group in ('7','8') then 'lesson-'||p_group else 'lesson-1' end;
  pattern text:=case when p_group in ('7','8') then lesson||'-adapt-%' else 'lesson-1-exam4-%' end;
begin
  perform public.ny_guard(p_key);
  if p_group is null or p_group !~ '^[1-8]$' then raise exception 'bad group'; end if;
  return (
    with recent as (
      select f.sid,f.level,f.design,f.changed_at,s.name
      from public.ny_trees f join public.ny_students s on s.sid=f.sid and s.grp=f.grp
      where f.grp=p_group and f.changed_at>now()-interval '24 hours'
    ), wins as (
      select distinct a.sid,t.id,t.level,t.pos,t.num,
        case when t.level=lesson and exists(
          select 1 from public.ny_attempts m where m.sid=a.sid and m.task=a.task and not m.ok
        ) then 0.5 else 1 end as stars
      from public.ny_attempts a join public.ny_tasks t on t.id=a.task
      where a.ok and a.sid in (select sid from recent)
        and ((t.level=lesson and t.id like pattern) or t.level in ('easy','mid','hard'))
    ), scored as (
      select r.*, r.level=lesson as current_lesson,
        (select coalesce(sum(w.stars),0) from wins w where w.sid=r.sid and w.level=r.level
          and (r.level=lesson or w.pos between 0 and 6)) as earned
      from recent r
    ), display as (
      -- В уроке у каждого участника своя ёлка. В старой тренировке выбираем лучший уровень.
      select distinct on (owner) * from (
        select *,case when current_lesson then sid::text else lower(replace(name,'ё','е')) end as owner
        from scored s where current_lesson or not exists(
          select 1 from recent r where r.sid=s.sid and r.level=lesson)
      ) choices order by owner,earned desc,changed_at desc,sid,level
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'name',split_part(d.name,' ',1)||case when split_part(d.name,' ',2) in ('','—') then '' else ' '||split_part(d.name,' ',2) end,
      'solved',coalesce((select jsonb_agg(w.num order by w.pos/7,substring(w.num from '^[0-9]+')::int,w.num)
          from wins w where w.sid=d.sid and (w.level=lesson)=d.current_lesson),'[]'::jsonb),
      'lesson',d.current_lesson,'rank',d.earned,'design',d.design
    ) order by d.name,d.sid),'[]'::jsonb) from display d
  );
end $$;

revoke all on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text), public.ny_clearing_ready(text) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on public.ny_trees from %I',role_name);
      execute format('revoke all on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text), public.ny_clearing_ready(text) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_tree_save(text,uuid,text,text,jsonb), public.ny_clearing(text,text), public.ny_clearing_ready(text) to anon;
  end if;
end $$;
commit;
