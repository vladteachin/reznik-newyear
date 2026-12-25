-- Happy New Code. Выполнять в базе игры только после согласования.
-- Никаких списков групп или сведений об отсутствующих здесь нет.
begin;
set local search_path=public,pg_temp;

create table if not exists public.ny_entries(
  sid uuid not null references public.ny_students(sid) on delete cascade,
  entered_at timestamptz not null default now(),
  primary key(sid,entered_at)
);
create table if not exists public.ny_reveals(
  sid uuid not null references public.ny_students(sid) on delete cascade,
  task text not null references public.ny_tasks(id),
  opened_at timestamptz not null default now(),
  primary key(sid,task)
);
alter table public.ny_entries enable row level security;
alter table public.ny_reveals enable row level security;
revoke all on public.ny_entries, public.ny_reveals from public;

-- Одна очередь для всех экземпляров сервера. Задание фиксируется при нажатии.
alter table public.ny_students add column if not exists playing_at timestamptz;
create table if not exists public.ny_finales(
  sid uuid primary key references public.ny_students(sid) on delete cascade,
  task text not null references public.ny_tasks(id),
  requested_at timestamptz not null default now(),
  shown_at timestamptz
);
alter table public.ny_finales enable row level security;
revoke all on public.ny_finales from public;

-- Пока не загружены все закрытые материалы варианта, вход не записывает посещение.
create or replace function public.ny_exam_ready(p_key text,p_level text,p_tasks text[])
returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  return coalesce(cardinality(p_tasks)>0 and p_level in ('lesson-1','lesson-7','lesson-8')
    and not exists(
      select 1 from unnest(p_tasks) as requested(id)
      where not exists(
        select 1 from ny_tasks t where t.id=requested.id and t.level=p_level
          and length(btrim(t.answer))>0 and exists(
            select 1 from jsonb_array_elements(case when jsonb_typeof(t.solution)='array'
              then t.solution else '[]'::jsonb end) as part
            where coalesce(part->>'code','') ~ '[^[:space:]]'
               or coalesce(part->>'text','') ~ '[^[:space:]]'
          )
      )
    ),false);
end $$;

create or replace function public.ny_target(p_sid uuid) returns text
language sql stable set search_path=public,pg_temp as $$
  select task from ny_finales where sid=p_sid and shown_at is null
$$;
revoke all on function public.ny_target(uuid) from public;

create or replace function public.ny_ping(p_key text, p_sid uuid, p_level text, p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_task='' then
    update ny_students set playing_at=null where sid=p_sid;
  else
    update ny_students s set seen_at=now(),playing_at=now(),level=p_level,task=p_task
      where s.sid=p_sid and exists(select 1 from ny_tasks t where t.id=p_task and t.level=p_level)
        and (p_level not like 'lesson-%' or
          (p_level='lesson-1' and s.grp in ('1','2','3','4','5','6')) or
          (s.grp in ('7','8') and p_level='lesson-'||s.grp));
  end if;
  return jsonb_build_object('known',found,'pending',ny_target(p_sid),
    'seen',exists(select 1 from ny_finales where sid=p_sid and shown_at is not null));
end $$;

create or replace function public.ny_show_finales(p_key text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare scheduled integer;
begin
  perform ny_guard(p_key);
  insert into ny_finales(sid,task)
    select s.sid,s.task from ny_students s join ny_tasks t on t.id=s.task and t.level=s.level
    where s.playing_at>now()-interval '150 seconds'
    order by s.sid on conflict (sid) do nothing;
  get diagnostics scheduled=row_count;
  return jsonb_build_object('scheduled',scheduled);
end $$;

-- Учитель и личный порог используют одну запись на ученика, даже при двух открытых вкладках.
create or replace function public.ny_start_finale(p_key text,p_sid uuid,p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare goal int; winners int; finished int; total int; issued boolean;
        cohort text; lesson text; pattern text; required int;
begin
  perform ny_guard(p_key);
  select case when s.grp='1' then 15 when s.grp='3' then 12
              when s.grp in ('2','4','5','6') then 9
              when s.grp='7' then 6 when s.grp='8' then 8 end, s.grp
    into goal,cohort from ny_students s where s.sid=p_sid for update;
  if not found or not (exists(select 1 from ny_attempts where sid=p_sid and task=p_task and ok)
      or exists(select 1 from ny_reveals where sid=p_sid and task=p_task))
    then return jsonb_build_object('start',false); end if;
  if exists(select 1 from ny_finales where sid=p_sid and shown_at is not null)
    then return jsonb_build_object('start',false,'seen',true); end if;

  if ny_target(p_sid) is distinct from p_task then
    -- Считаем только задачи своего варианта. Разбор завершает задачу без балла.
    lesson:=case when cohort in ('7','8') then 'lesson-'||cohort else 'lesson-1' end;
    pattern:=case when cohort in ('7','8') then lesson||'-adapt-%' else 'lesson-1-exam4-%' end;
    required:=case cohort when '7' then 12 when '8' then 16 else 27 end;
    if goal is null or not exists(select 1 from ny_tasks where id=p_task
           and level=lesson and id like pattern) then
      return jsonb_build_object('start',false);
    end if;
    select count(*) filter(where won),count(*) filter(where won or reviewed),count(*)
      into winners,finished,total from (
       select exists(select 1 from ny_attempts a where a.sid=p_sid and a.task=t.id and a.ok) as won,
              exists(select 1 from ny_reveals r where r.sid=p_sid and r.task=t.id) as reviewed
       from ny_tasks t where t.level=lesson and t.id like pattern
      ) progress;
    if winners<goal and (total<>required or finished<>total) then
      return jsonb_build_object('start',false);
    end if;
  end if;
  insert into ny_finales(sid,task,shown_at) values(p_sid,p_task,now())
    on conflict(sid) do update set task=excluded.task,shown_at=excluded.shown_at
      where ny_finales.shown_at is null;
  issued:=found;
  return jsonb_build_object('start',issued,'seen',true);
end $$;

create or replace function public.ny_hello(p_key text, p_sid uuid, p_name text, p_group text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_name !~ '^[^\s\d<>&"]{2,30}( [^\s\d<>&"]{1,30}){1,3}$' then raise exception 'bad name'; end if;
  if p_group !~ '^[^<>&"]{1,20}$' then raise exception 'bad group'; end if;
  insert into ny_students(sid,name,grp) values(p_sid,p_name,p_group)
    on conflict(sid) do update set name=excluded.name, grp=excluded.grp, seen_at=now(), playing_at=null;
  insert into ny_entries(sid) values(p_sid) on conflict do nothing;
  return jsonb_build_object(
    'finalSeen',exists(select 1 from ny_finales where sid=p_sid and shown_at is not null),
    'solved',coalesce((select jsonb_agg(distinct task) from ny_attempts where sid=p_sid and ok),'[]'::jsonb),
    'missed',coalesce((select jsonb_agg(distinct task) from ny_attempts where sid=p_sid and not ok),'[]'::jsonb),
    'revealed',coalesce((select jsonb_agg(task) from ny_reveals where sid=p_sid),'[]'::jsonb)
  );
end $$;

-- Проверка ответа и открытие кода блокируют одну строку ученика на время операции.
-- Первое из двух событий (верный ответ или открытие) определяет результат.
create or replace function public.ny_check(p_key text, p_sid uuid, p_task text, p_answer text, p_code text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare t ny_tasks; good boolean; bad int; recent int;
begin
  perform ny_guard(p_key);
  perform 1 from ny_students where sid=p_sid for update;
  if not found then raise exception 'unknown student'; end if;
  if exists(select 1 from ny_reveals where sid=p_sid and task=p_task) then
    return jsonb_build_object('ok',false,'revealed',true);
  end if;
  select * into t from ny_tasks where id=p_task;
  if not found then raise exception 'unknown task'; end if;
  if t.level like 'lesson-%' and not exists(
    select 1 from ny_students s where s.sid=p_sid and t.level=case
      when s.grp in ('1','2','3','4','5','6') then 'lesson-1'
      when s.grp in ('7','8') then 'lesson-'||s.grp end
  ) then raise exception 'unknown task'; end if;
  if length(regexp_replace(coalesce(p_code,''),'\s','','g'))<10 then return jsonb_build_object('error','code'); end if;
  if ny_clean(p_answer)='' then return jsonb_build_object('error','answer'); end if;
  select count(*) into recent from ny_attempts where sid=p_sid and at>now()-interval '12 seconds';
  if recent>=6 then return jsonb_build_object('error','slow'); end if;
  good := case
    when t.id ~ '^lesson-[78]-adapt-(6|8)$' then btrim(p_answer)=btrim(t.answer)
    when t.id ~ '^lesson-[78]-adapt-(9|10)$' then
      regexp_replace(btrim(p_answer),'\s*([\[\],])\s*','\1','g')=
      regexp_replace(btrim(t.answer),'\s*([\[\],])\s*','\1','g')
    else ny_clean(p_answer)=ny_clean(t.answer) end;
  insert into ny_attempts(sid,task,answer,code,ok) values(p_sid,p_task,left(p_answer,200),left(p_code,20000),good);
  update ny_students set seen_at=now(), playing_at=now(), task=p_task, level=t.level where sid=p_sid;
  select count(*) into bad from ny_attempts where sid=p_sid and task=p_task and not ok;
  return jsonb_build_object('ok',good,'misses',bad,'pending',ny_target(p_sid),'canReveal',not good and
    case when jsonb_typeof(t.solution)='array' then jsonb_array_length(t.solution)>0 else false end);
end $$;

-- Простое чтение не лишает награды. Оно доступно после решения или разбора.
create or replace function public.ny_solution(p_key text, p_sid uuid, p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if exists(select 1 from ny_attempts where sid=p_sid and task=p_task and ok)
     or exists(select 1 from ny_reveals where sid=p_sid and task=p_task)
  then return (select solution from ny_tasks where id=p_task); end if;
  return null;
end $$;

create or replace function public.ny_reveal(p_key text, p_sid uuid, p_task text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare parts jsonb; solved boolean;
begin
  perform ny_guard(p_key);
  perform 1 from ny_students where sid=p_sid for update;
  if not found then return null; end if;
  select bool_or(ok) into solved from ny_attempts where sid=p_sid and task=p_task;
  if solved is null then return null; end if;
  select solution into parts from ny_tasks where id=p_task;
  if parts is null or jsonb_typeof(parts)<>'array' then return null; end if;
  if not exists (
    select 1 from jsonb_array_elements(parts) as p
    where length(btrim(coalesce(p->>'code','')))>0
       or length(btrim(coalesce(p->>'text','')))>0
       or length(btrim(coalesce(p->>'img','')))>0
  ) then return null; end if;
  if not solved then
    insert into ny_reveals(sid,task) values(p_sid,p_task) on conflict do nothing;
    update ny_students set seen_at=now() where sid=p_sid;
  end if;
  return jsonb_build_object('solved',solved,'revealed',not solved,'solution',parts,'pending',ny_target(p_sid));
end $$;

create or replace function public.ny_admin(p_key text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  return jsonb_build_object('now',now(),
   'finales',jsonb_build_object(
      'active',(select count(*) from ny_students s where playing_at>now()-interval '150 seconds'
                 and not exists(select 1 from ny_finales f where f.sid=s.sid)),
      'waiting',(select count(*) from ny_finales where shown_at is null),
      'started',(select count(*) from ny_finales where shown_at is not null)),
   'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'level',level,'pos',pos,'num',num,'title',title,'answer',answer) order by level,pos),'[]') from ny_tasks),
   'students',(select coalesce(jsonb_agg(jsonb_build_object('sid',s.sid,'name',s.name,'group',s.grp,'level',s.level,'task',s.task,'seen',s.seen_at,'created',s.created_at,
      'entered',(select max(e.entered_at) from ny_entries e where e.sid=s.sid),
      'tasks',(select coalesce(jsonb_object_agg(x.task,x.v),'{}') from (select a.task,jsonb_build_object('tries',count(*),'ok',bool_or(a.ok),'last',(array_agg(a.answer order by a.at desc,a.id desc))[1],
        'revealed',(select r.opened_at from ny_reveals r where r.sid=s.sid and r.task=a.task)) v from ny_attempts a where a.sid=s.sid group by a.task) x)) order by s.seen_at desc),'[]') from ny_students s),
   'feed',(select coalesce(jsonb_agg(f),'[]') from (select a.id,a.sid,s.name,s.grp as "group",a.task,a.answer,a.ok,a.at from ny_attempts a join ny_students s using(sid) order by a.id desc limit 40) f));
end $$;

revoke all on function public.ny_exam_ready(text,text,text[]), public.ny_reveal(text,uuid,text), public.ny_show_finales(text),
  public.ny_start_finale(text,uuid,text) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated','service_role'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      if role_name <> 'service_role' then
        execute format('revoke all on public.ny_entries, public.ny_reveals, public.ny_finales from %I',role_name);
      end if;
      if has_function_privilege(role_name,'public.ny_check(text,uuid,text,text,text)','execute') then
        execute format('grant execute on function public.ny_exam_ready(text,text,text[]), public.ny_reveal(text,uuid,text), public.ny_show_finales(text), public.ny_start_finale(text,uuid,text) to %I',role_name);
      end if;
    end if;
  end loop;
end $$;
commit;
