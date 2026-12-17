create schema if not exists oma_internal;
revoke all on schema oma_internal from public,anon,authenticated;
create or replace function oma_internal.single_account() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- Auth fills app_metadata and confirms the email after inserting the row.
 -- Read the completed account at commit, never the original NEW metadata.
 if not exists (
   select 1 from auth.users u
   where u.id=new.id and lower(u.email)='__owner_email__'
     and u.email_confirmed_at is not null
     and u.raw_app_meta_data->>'oma_setup'='owner'
 ) then raise exception 'Private application'; end if;
 insert into public.oma_access(user_id) values(new.id);
 return new;
end $$;
revoke all on function oma_internal.single_account() from public,anon,authenticated;
drop trigger if exists oma_single_account on auth.users;
create constraint trigger oma_single_account after insert on auth.users
deferrable initially deferred for each row execute function oma_internal.single_account();
