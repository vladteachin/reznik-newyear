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

-- Вызывать можно только эти функции, и каждая сверяет ключ сервера.
do $$ begin
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function ny_hello(text,uuid,text,text), ny_ping(text,uuid,text,text), ny_check(text,uuid,text,text,text),
      ny_solution(text,uuid,text), ny_admin(text), ny_admin_code(text,uuid,text), ny_admin_keys(text), ny_seed(text,jsonb) to anon;
  end if;
end $$;

-- Звёзды: с первого раза 1, после ошибки 0,5, открытый разбор 0. Данные не меняются.
create or replace function public.ny_start_finale(p_key text,p_sid uuid,p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare goal int; winners numeric; finished int; total int; issued boolean;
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
    -- Считаем только задачи своего варианта. Решение с первого раза даёт звезду,
    -- после ошибки 0,5 звезды. Разбор завершает задачу без звезды.
    lesson:=case when cohort in ('7','8') then 'lesson-'||cohort else 'lesson-1' end;
    pattern:=case when cohort in ('7','8') then lesson||'-adapt-%' else 'lesson-1-exam4-%' end;
    required:=case cohort when '7' then 12 when '8' then 16 else 27 end;
    if goal is null or not exists(select 1 from ny_tasks where id=p_task
           and level=lesson and id like pattern) then
      return jsonb_build_object('start',false);
    end if;
    select coalesce(sum(case when won and missed then 0.5 when won then 1 else 0 end),0),
           count(*) filter(where won or reviewed),count(*)
      into winners,finished,total from (
       select exists(select 1 from ny_attempts a where a.sid=p_sid and a.task=t.id and a.ok) as won,
              exists(select 1 from ny_attempts a where a.sid=p_sid and a.task=t.id and not a.ok) as missed,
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

-- Задания 1, 3, 4, 7, 11, 12 и 18 решают и без программы, код к ним можно не прикладывать.
-- В адаптации это 11 (граф) и 12 (код Фано), остальные задачи там на программирование.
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
  if p_task !~ '^lesson-(1-exam4|9-povt4)-(1|3|4|7|11|12|18)$|^lesson-[78]-adapt-(11|12)$'
    and length(regexp_replace(coalesce(p_code,''),'\s','','g'))<10 then return jsonb_build_object('error','code'); end if;
  if ny_clean(p_answer)='' then return jsonb_build_object('error','answer'); end if;
  select count(*) into recent from ny_attempts where sid=p_sid and at>now()-interval '12 seconds';
  if recent>=6 then return jsonb_build_object('error','slow'); end if;
  good := case
    when t.id ~ '^lesson-[78]-adapt-(6|8)$' then btrim(p_answer)=btrim(t.answer)
    when t.id ~ '^lesson-[78]-adapt-(9|10)$' then
      regexp_replace(btrim(p_answer),'\s*([\[\],])\s*','\1','g')=
      regexp_replace(btrim(t.answer),'\s*([\[\],])\s*','\1','g')
    else ny_clean(p_answer)=ny_clean(t.answer) end;
  insert into ny_attempts(sid,task,answer,code,ok) values(p_sid,p_task,left(p_answer,200),left(coalesce(p_code,''),20000),good);
  update ny_students set seen_at=now(), playing_at=now(), task=p_task, level=t.level where sid=p_sid;
  select count(*) into bad from ny_attempts where sid=p_sid and task=p_task and not ok;
  return jsonb_build_object('ok',good,'misses',bad,'pending',ny_target(p_sid),'canReveal',not good and
    case when jsonb_typeof(t.solution)='array' then jsonb_array_length(t.solution)>0 else false end);
end $$;

-- Кнопка «Идём готовиться к Новому году» появляется у всех учеников по команде преподавателя.
-- Команда действует 12 часов, чтобы к следующему уроку кнопка сама пропала.
create or replace function public.ny_party_on() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from ny_config where key='party' and value::timestamptz>now()-interval '12 hours');
$$;

create or replace function public.ny_show_party(p_key text,p_on boolean) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_on then
    insert into ny_config(key,value) values('party',now()::text) on conflict(key) do update set value=excluded.value;
  else
    delete from ny_config where key='party';
  end if;
  return jsonb_build_object('party',ny_party_on());
end $$;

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
  return jsonb_build_object('known',found,'party',ny_party_on(),'pending',ny_target(p_sid),
    'seen',exists(select 1 from ny_finales where sid=p_sid and shown_at is not null));
end $$;

create or replace function public.ny_admin(p_key text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  return jsonb_build_object('now',now(),'party',ny_party_on(),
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

revoke all on function public.ny_party_on(), public.ny_show_party(text,boolean) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on function public.ny_party_on(), public.ny_show_party(text,boolean) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_show_party(text,boolean) to anon;
  end if;
end $$;

-- Односторонняя загрузка списка учеников. Исторические входы и результаты игры не используются для сверки.
begin;
create table if not exists public.ny_roster (
  student_ref text not null check (student_ref ~ '^[A-Za-z0-9._:-]{1,128}$'),
  first_name text not null check (first_name ~ '^[^[:space:][:digit:]<>&"]{2,30}$'),
  last_name text not null check (last_name ~ '^[^[:space:][:digit:]<>&"]{1,30}$'),
  middle_name text check (middle_name ~ '^[^[:space:][:digit:]<>&"]{1,30}$'),
  grp text not null check (grp ~ '^[1-8]$'),
  synced_at timestamptz not null,
  primary key (student_ref,grp),
  check (length(concat_ws(' ',first_name,last_name,middle_name))<=80)
);
alter table public.ny_roster enable row level security;
revoke all on table public.ny_roster from public;

-- Принимается полный снимок активных участников. Ошибка откатывает замену целиком.
create or replace function public.ny_roster_replace(p_rows jsonb,p_as_of timestamptz)
returns integer language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare loaded integer;
begin
  if p_as_of is null or not isfinite(p_as_of) or jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows)=0 then raise exception 'invalid roster'; end if;
  lock table public.ny_roster in exclusive mode;
  if exists(select 1 from public.ny_roster where synced_at>=p_as_of) then
    raise exception 'outdated roster';
  end if;
  delete from public.ny_roster;
  insert into public.ny_roster(student_ref,first_name,last_name,middle_name,grp,synced_at)
    select btrim(student_ref),btrim(first_name),btrim(last_name),nullif(btrim(middle_name),''),btrim(grp),p_as_of
    from jsonb_to_recordset(p_rows) as s(student_ref text,first_name text,last_name text,middle_name text,grp text);
  get diagnostics loaded=row_count;
  return loaded;
end $$;

create or replace function public.ny_roster_key(p_text text)
returns text language sql immutable strict set search_path=pg_catalog as $$
  select lower(translate(btrim(regexp_replace(p_text,'[[:space:]]+',' ','g')),
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯё‐‑–—’ʼ',
    'абвгдеежзийклмнопрстуфхцчшщъыьэюяе----'''''));
$$;

-- Только сервер игры. Ни список учеников, ни список возможных групп клиенту не возвращаются.
create or replace function public.ny_roster_match(p_key text,p_input text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare needle text; entry public.ny_roster%rowtype;
begin
  perform public.ny_guard(p_key);
  if not exists(select 1 from public.ny_roster) then return jsonb_build_object('error','roster_offline'); end if;
  needle:=public.ny_roster_key(p_input);
  begin
    select * into strict entry from public.ny_roster
    where needle in (
      public.ny_roster_key(first_name||' '||last_name),
      public.ny_roster_key(last_name||' '||first_name),
      public.ny_roster_key(first_name||' '||last_name||' '||middle_name),
      public.ny_roster_key(last_name||' '||first_name||' '||middle_name),
      public.ny_roster_key(first_name||' '||middle_name||' '||last_name)
    );
  exception
    when no_data_found then return jsonb_build_object('error','missing');
    when too_many_rows then return jsonb_build_object('error','ambiguous');
  end;
  if exists(select 1 from public.ny_roster where student_ref=entry.student_ref and grp<>entry.grp) then
    return jsonb_build_object('error','ambiguous');
  end if;
  return jsonb_build_object('ref',entry.student_ref,'group',entry.grp,'name',entry.first_name||' '||entry.last_name);
end $$;

create or replace function public.ny_roster_status(p_key text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  perform public.ny_guard(p_key);
  return (select jsonb_build_object('updated',max(synced_at),'groups',count(distinct grp)) from public.ny_roster);
end $$;

revoke all on function public.ny_roster_key(text),public.ny_roster_match(text,text),public.ny_roster_status(text),
  public.ny_roster_replace(jsonb,timestamptz) from public;
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=r) then
      execute format('revoke all on table public.ny_roster from %I',r);
      execute format('revoke all on function public.ny_roster_key(text),public.ny_roster_match(text,text),
        public.ny_roster_status(text),public.ny_roster_replace(jsonb,timestamptz) from %I',r);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_roster_match(text,text),public.ny_roster_status(text) to anon;
  end if;
  if exists(select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.ny_roster_replace(jsonb,timestamptz) to service_role;
  end if;
end $$;
commit;

-- Ставки на странице рулетки: будет ли ЕГЭ 2027 самым сложным за всю историю.
-- С одного устройства один голос, его можно передвинуть. Имён здесь нет.
create table if not exists public.ny_bets(
  voter uuid primary key, choice text not null check(choice in ('yes','no')),
  at timestamptz not null default now());
alter table public.ny_bets enable row level security;

create or replace function public.ny_bet(p_key text,p_voter uuid,p_choice text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_choice in ('yes','no') then
    insert into ny_bets(voter,choice) values(p_voter,p_choice)
      on conflict(voter) do update set choice=excluded.choice,at=now();
  end if;
  return (select jsonb_build_object('yes',count(*) filter(where choice='yes'),'no',count(*) filter(where choice='no'),
    'mine',(select choice from ny_bets where voter=p_voter)) from ny_bets);
end $$;

revoke all on function public.ny_bet(text,uuid,text) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on table public.ny_bets from %I',role_name);
      execute format('revoke all on function public.ny_bet(text,uuid,text) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_bet(text,uuid,text) to anon;
  end if;
end $$;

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
