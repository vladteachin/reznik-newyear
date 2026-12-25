-- База новогодней игры. Прямого доступа к таблицам нет ни у кого, только через функции ny_*.
create table if not exists ny_tasks(
  id text primary key, level text not null, pos int not null, num text not null,
  title text not null, answer text not null, solution jsonb not null default '[]');
alter table ny_tasks alter column num type text;
create table if not exists ny_students(
  sid uuid primary key, name text not null, level text, task text,
  created_at timestamptz not null default now(), seen_at timestamptz not null default now());
create table if not exists ny_attempts(
  id bigint generated always as identity primary key,
  sid uuid not null references ny_students on delete cascade,
  task text not null references ny_tasks,
  answer text not null, code text not null, ok boolean not null,
  at timestamptz not null default now());
create index if not exists ny_attempts_sid on ny_attempts(sid, task, at);
create table if not exists ny_config(key text primary key, value text not null);
alter table ny_tasks enable row level security;
alter table ny_students add column if not exists grp text not null default '';
alter table ny_students enable row level security;
alter table ny_attempts enable row level security;
alter table ny_config enable row level security;

create or replace function ny_clean(p text) returns text language sql immutable as
$$ select regexp_replace(btrim(translate(lower(coalesce(p,'')), ',;ухн', '  yxh')), '\s+', ' ', 'g') $$;

create or replace function ny_guard(p_key text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from ny_config where key='server' and value=encode(sha256(convert_to(coalesce(p_key,''),'UTF8')),'hex'))
  then raise exception 'forbidden'; end if;
end $$;

drop function if exists ny_hello(text,uuid,text);
create or replace function ny_hello(p_key text, p_sid uuid, p_name text, p_group text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  if p_name !~ '^[^\s\d<>&"]{2,30}( [^\s\d<>&"]{1,30}){1,3}$' then raise exception 'bad name'; end if;
  if p_group !~ '^[^<>&"]{1,20}$' then raise exception 'bad group'; end if;
  insert into ny_students(sid,name,grp) values(p_sid,p_name,p_group)
    on conflict(sid) do update set name=excluded.name, grp=excluded.grp, seen_at=now();
  return jsonb_build_object('solved',coalesce((select jsonb_agg(distinct task) from ny_attempts where sid=p_sid and ok),'[]'::jsonb));
end $$;

create or replace function ny_ping(p_key text, p_sid uuid, p_level text, p_task text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  update ny_students set seen_at=now(), level=left(p_level,20), task=left(p_task,40) where sid=p_sid;
  return jsonb_build_object('known',found);
end $$;

-- Ответ без кода не принимается. После трёх ошибок или верного ответа база отдаёт решение.
create or replace function ny_check(p_key text, p_sid uuid, p_task text, p_answer text, p_code text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare t ny_tasks; good boolean; bad int; recent int;
begin
  perform ny_guard(p_key);
  perform 1 from ny_students where sid=p_sid for update;
  if not found then raise exception 'unknown student'; end if;
  select * into t from ny_tasks where id=p_task;
  if not found then raise exception 'unknown task'; end if;
  if length(regexp_replace(coalesce(p_code,''),'\s','','g'))<10 then return jsonb_build_object('error','code'); end if;
  if ny_clean(p_answer)='' then return jsonb_build_object('error','answer'); end if;
  select count(*) into recent from ny_attempts where sid=p_sid and at>now()-interval '12 seconds';
  if recent>=6 then return jsonb_build_object('error','slow'); end if;
  good := ny_clean(p_answer)=ny_clean(t.answer);
  insert into ny_attempts(sid,task,answer,code,ok) values(p_sid,p_task,left(p_answer,200),left(p_code,20000),good);
  update ny_students set seen_at=now(), task=p_task, level=t.level where sid=p_sid;
  select count(*) into bad from ny_attempts where sid=p_sid and task=p_task and not ok;
  return jsonb_build_object('ok',good,'misses',bad,'solution',case when good or bad>=3 then t.solution end);
end $$;

create or replace function ny_solution(p_key text, p_sid uuid, p_task text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  if exists(select 1 from ny_attempts where sid=p_sid and task=p_task and ok)
     or (select count(*) from ny_attempts where sid=p_sid and task=p_task and not ok)>=3
  then return (select solution from ny_tasks where id=p_task); end if;
  return null;
end $$;

create or replace function ny_admin(p_key text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  return jsonb_build_object('now',now(),
   'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'level',level,'pos',pos,'num',num,'title',title,'answer',answer) order by level,pos),'[]') from ny_tasks),
   'students',(select coalesce(jsonb_agg(jsonb_build_object('sid',s.sid,'name',s.name,'group',s.grp,'level',s.level,'task',s.task,'seen',s.seen_at,'created',s.created_at,
      'tasks',(select coalesce(jsonb_object_agg(x.task,x.v),'{}') from (select a.task,jsonb_build_object('tries',count(*),'ok',bool_or(a.ok),'last',(array_agg(a.answer order by a.at desc))[1]) v from ny_attempts a where a.sid=s.sid group by a.task) x)) order by s.seen_at desc),'[]') from ny_students s),
   'feed',(select coalesce(jsonb_agg(f),'[]') from (select a.id,a.sid,s.name,s.grp as "group",a.task,a.answer,a.ok,a.at from ny_attempts a join ny_students s using(sid) order by a.id desc limit 40) f));
end $$;

-- Ответы и разборы для режима проверки игры, только после входа преподавателя.
create or replace function ny_admin_keys(p_key text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  return (select coalesce(jsonb_object_agg(id,jsonb_build_object('answer',answer,'solution',solution)),'{}') from ny_tasks);
end $$;

-- Заливка задач командой node dev/seed.mjs
create or replace function ny_seed(p_key text, p_rows jsonb) returns integer
language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  perform ny_guard(p_key);
  insert into ny_tasks(id,level,pos,num,title,answer,solution)
    select r->>'id',r->>'level',(r->>'pos')::int,r->>'num',r->>'title',r->>'answer',r->'solution' from jsonb_array_elements(p_rows) r
    on conflict(id) do update set level=excluded.level,pos=excluded.pos,num=excluded.num,title=excluded.title,answer=excluded.answer,solution=excluded.solution;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function ny_admin_code(p_key text, p_sid uuid, p_task text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  perform ny_guard(p_key);
  return (select coalesce(jsonb_agg(jsonb_build_object('answer',answer,'code',code,'ok',ok,'at',at) order by id desc),'[]') from ny_attempts where sid=p_sid and task=p_task);
end $$;
revoke all on function ny_guard(text) from public;

-- Вызывать можно только эти функции, и каждая сверяет ключ сервера.
do $$ begin
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function ny_hello(text,uuid,text,text), ny_ping(text,uuid,text,text), ny_check(text,uuid,text,text,text),
      ny_solution(text,uuid,text), ny_admin(text), ny_admin_code(text,uuid,text), ny_admin_keys(text), ny_seed(text,jsonb) to anon;
  end if;
end $$;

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
