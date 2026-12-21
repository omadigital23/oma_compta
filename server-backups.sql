-- Apply after schema.sql. Only the Edge function and the scheduler have access.
create schema oma_private;
revoke all on schema oma_private from public,anon,authenticated;
grant usage on schema oma_private to service_role;

create table oma_private.settings(
 owner_id uuid primary key,
 hours int not null default 24 check(hours in(0,1,24,168)),
 keep_count int not null default 7 check(keep_count between 1 and 14),
 checked timestamptz,
 failure text
);
create table oma_private.copies(
 owner_id uuid not null, id uuid default gen_random_uuid(),
 created_at timestamptz not null default clock_timestamp(),
 revision int not null, companies jsonb not null,
 primary key(owner_id,id)
);
create table oma_private.files(
 owner_id uuid not null, hash text not null, content bytea not null,
 primary key(owner_id,hash),
 check(length(content) between 1 and 2000000 and encode(sha256(content),'hex')=hash)
);
alter table oma_private.settings enable row level security;
alter table oma_private.copies enable row level security;
alter table oma_private.files enable row level security;
grant select, insert, update, delete on all tables in schema oma_private to service_role;

create function oma_private.hashes(data jsonb)
returns table(hash text) language sql immutable set search_path='' as $$
 select distinct e->>'hash' from jsonb_array_elements(data) c
 cross join lateral jsonb_array_elements(c->'evidence') e
$$;

create function public.oma_backup(p_owner uuid,p_op text,p_args jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 s oma_private.settings;
 b public.oma_books;
 copy_data jsonb;
 result jsonb;
 h text;
begin
 if not exists(select from public.oma_access where user_id=p_owner) then raise exception 'access'; end if;
 insert into oma_private.settings(owner_id) values(p_owner) on conflict do nothing;
 select * into s from oma_private.settings where owner_id=p_owner for update;
 select * into b from public.oma_books where owner_id=p_owner order by revision desc limit 1;
 if p_op='file_put' then
   h:=p_args->>'hash';
   if not exists(select from oma_private.hashes(b.companies) e where e.hash=h) then raise exception 'unknown file'; end if;
   if not exists(select from oma_private.files where owner_id=p_owner and hash=h) then
     if pg_database_size(current_database())>420000000 or
       (select coalesce(sum(length(content)),0) from oma_private.files where owner_id=p_owner)>98000000
       then raise exception 'capacity'; end if;
     insert into oma_private.files values(p_owner,h,decode(p_args->>'data','base64'));
   end if;
   return '{}'::jsonb;
 elsif p_op='read' or p_op='file' then
   select companies,jsonb_build_object('revision',revision,'companies',companies)
     into copy_data,result from oma_private.copies where owner_id=p_owner and id=(p_args->>'id')::uuid;
   if result is null then raise exception 'missing'; end if;
   if p_op='read' then return result; end if;
   h:=p_args->>'hash';
   if not exists(select from oma_private.hashes(copy_data) e where e.hash=h) then raise exception 'missing'; end if;
   select jsonb_build_object('content',replace(encode(content,'base64'),chr(10),'')) into result
    from oma_private.files where owner_id=p_owner and hash=h;
   if result is null then raise exception 'missing'; end if;
   return result;
 elsif p_op='settings' then
   update oma_private.settings set hours=(p_args->>'hours')::int,keep_count=(p_args->>'keep')::int,
     checked=case when hours<>(p_args->>'hours')::int then null else checked end
     where owner_id=p_owner returning * into s;
 elsif p_op='delete' then
   delete from oma_private.copies where owner_id=p_owner and id=(p_args->>'id')::uuid;
   if not found then raise exception 'missing'; end if;
 elsif p_op='run' or p_op='tick' then
   if p_op='tick' and (s.hours=0 or (s.failure is null and date_trunc('hour',s.checked)+make_interval(hours=>s.hours)>now())) then return '{}'::jsonb; end if;
   s.failure:=null;
   if b.revision is null or jsonb_array_length(b.companies)=0 then
     s.failure:='empty';
   elsif exists(select from oma_private.hashes(b.companies) e where not exists
      (select from oma_private.files f where f.owner_id=p_owner and f.hash=e.hash)) then
     s.failure:='files';
   elsif pg_database_size(current_database())>440000000 then
     s.failure:='capacity';
   elsif p_op='run' or not exists(select from oma_private.copies where owner_id=p_owner and revision=b.revision) then
     insert into oma_private.copies(owner_id,revision,companies) values(p_owner,b.revision,b.companies);
   end if;
   update oma_private.settings set checked=now(),failure=s.failure where owner_id=p_owner returning * into s;
 elsif p_op<>'list' or p_op is null then raise exception 'unknown operation';
 end if;
 if p_op in ('tick','run','settings') then
   delete from oma_private.copies where owner_id=p_owner and id in
    (select id from oma_private.copies where owner_id=p_owner order by created_at desc,id desc offset s.keep_count);
 end if;
 if p_op in ('tick','run','settings','delete') then
   delete from oma_private.files f where f.owner_id=p_owner
    and not exists(select from oma_private.hashes(b.companies) e where e.hash=f.hash)
    and not exists(select from oma_private.copies c cross join lateral oma_private.hashes(c.companies) e
       where c.owner_id=p_owner and e.hash=f.hash);
 end if;
 return jsonb_build_object('hours',s.hours,'keep',s.keep_count,'checked',s.checked,'failure',s.failure,
   'missing',coalesce((select jsonb_agg(e.hash) from oma_private.hashes(b.companies) e where not exists
   (select from oma_private.files f where f.owner_id=p_owner and f.hash=e.hash)),'[]'::jsonb),
   'copies',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'date',created_at)
      order by created_at desc,id desc) from oma_private.copies where owner_id=p_owner),'[]'::jsonb));
end $$;
revoke all on function public.oma_backup(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.oma_backup(uuid,text,jsonb) to service_role;
grant execute on function oma_private.hashes(jsonb) to service_role;

-- Scheduler (Supabase only)
create extension if not exists pg_cron;
select cron.schedule('oma-server-backups','5 * * * *',
  $job$select public.oma_backup(user_id,'tick') is not null from public.oma_access;$job$);
select public.oma_backup(user_id,'tick') is not null from public.oma_access;
