-- Privacy check with two invented people. Paste it into the SQL editor after schema.sql.
-- It always ends with an error on purpose, so every test row is rolled back. Look for ALL CHECKS PASSED in the message.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); t text; n int; bad text := ''; checked int := 0;
begin
  insert into auth.users (id) values (a), (b);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.foods (name, kcal) values ('private to a', 100);
  insert into public.user_settings (display_name) values ('a');
  select count(*) into n from public.foods; if n <> 1 then bad := bad || ' owner cannot read;'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated')::text, true);
  select count(*) into n from public.foods; if n <> 0 then bad := bad || ' readable without code;'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'passkey')))::text, true);
  select count(*) into n from public.foods; if n <> 1 then bad := bad || ' passkey cannot read;'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'aal', 'aal1', 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password')))::text, true);
  select count(*) into n from public.foods; if n <> 0 then bad := bad || ' password alone reads;'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  select count(*) into n from public.foods; if n <> 0 then bad := bad || ' b reads a;'; end if;
  update public.foods set name = 'x'; get diagnostics n = row_count; if n <> 0 then bad := bad || ' b edits a;'; end if;
  begin insert into public.foods (user_id, name, kcal) values (a, 'x', 1); bad := bad || ' b writes as a;'; exception when insufficient_privilege then null; end;
  begin delete from public.foods; bad := bad || ' delete allowed;'; exception when insufficient_privilege then null; end;
  set local role anon;
  begin select count(*) into n from public.foods; bad := bad || ' anon reads;'; exception when insufficient_privilege then null; end;
  begin perform public.claim_ai_call('food'); bad := bad || ' anon uses ai;'; exception when insufficient_privilege then null; end;
  reset role;
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r' loop
    checked := checked + 1;
    if not exists (select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relname = t and c.relrowsecurity)
      or not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t and p.permissive = 'RESTRICTIVE') then bad := bad || ' ' || t || ' is open;'; end if;
    if has_table_privilege('anon', 'public.' || t, 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.' || t, 'delete,truncate') then bad := bad || ' ' || t || ' has extra rights;'; end if;
  end loop;
  if exists (select 1 from storage.buckets where id = 'photos' and public) then bad := bad || ' photos are public;'; end if;
  raise exception 'ROLLED BACK. % tables checked. %', checked, case when bad = '' then 'ALL CHECKS PASSED' else 'PROBLEMS:' || bad end;
end $$;
