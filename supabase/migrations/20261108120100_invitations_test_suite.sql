-- ============================================================================
-- Regression suite for wedding invitations (brief 06, slice 1).
--
-- Same mechanics as tests.availability_suite: fixtures live inside a plpgsql
-- subtransaction rolled back by a sentinel exception, results survive in array
-- variables. Access rules are checked by impersonating anon / authenticated
-- with set_config('role', ...), which is what PostgREST does per request.
--
-- Run with:  select * from tests.invitations_suite();
-- ============================================================================

create schema if not exists tests;

create or replace function tests.invitations_suite()
returns table (case_name text, passed boolean, detail text)
language plpgsql
as $$
declare
  n text[] := '{}';
  p boolean[] := '{}';
  d text[] := '{}';

  staff_uid uuid;
  cust_id   uuid;
  other_id  uuid;
  ord_id    uuid;
  inv_id    uuid;
  admin_tok text;
  pid1      uuid;
  tok1 text;
  pid2 uuid;
  tok2 text;

  r    jsonb;
  ok   boolean;
  txt  text;
  cnt  int;
  t    date := business_today();
  i    int;
begin
  begin
    select user_id into staff_uid from staff limit 1;

    insert into customers (name) values ('Test Novios') returning id into cust_id;
    insert into customers (name) values ('Test Otro')   returning id into other_id;
    insert into orders (customer_id, status, pickup_date, agreed_return_date, billed_days)
      values (cust_id, 'confirmed', t + 30, t + 31, 1) returning id into ord_id;

    -- ================================================================ 1
    -- anon cannot read any invitation table or view directly.
    perform set_config('role', 'anon', true);
    cnt := 0;
    begin perform 1 from invitations limit 1;             exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform 1 from invitation_parties limit 1;      exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform 1 from invitation_rsvps limit 1;        exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform 1 from invitation_party_status limit 1; exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform 1 from invitation_headcount limit 1;    exception when insufficient_privilege then cnt := cnt + 1; end;
    reset role;
    n := n || text 'anon: tables and views denied';
    p := p || (cnt = 5);
    d := d || format('denied %s of 5', cnt);

    -- ================================================================ 2
    -- anon cannot reach staff or internal functions.
    perform set_config('role', 'anon', true);
    cnt := 0;
    begin perform create_invitation(ord_id, null, 'test-x', t + 30);
      exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform invitation_record_rsvp(gen_random_uuid(), true, 1, null, null, 'guest');
      exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform invitation_by_admin_token('x');
      exception when insufficient_privilege then cnt := cnt + 1; end;
    begin perform invitation_new_token();
      exception when insufficient_privilege then cnt := cnt + 1; end;
    reset role;
    n := n || text 'anon: staff/internal functions denied';
    p := p || (cnt = 4);
    d := d || format('denied %s of 4', cnt);

    -- ================================================================ 3
    -- Staff creates an invitation from an order; customer comes from the order.
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    r := create_invitation(ord_id, null, 'test-ana-y-luis', t + 30);
    reset role;
    inv_id    := (r->>'id')::uuid;
    admin_tok := r->>'admin_token';
    n := n || text 'staff: create_invitation from order';
    p := p || ((r->>'ok')::boolean and length(admin_tok) = 22
               and (select customer_id = cust_id and created_by = staff_uid
                    from invitations where id = inv_id));
    d := d || r::text;

    -- ================================================================ 4
    n := n || text 'staff: duplicate slug rejected';
    perform set_config('role', 'authenticated', true);
    r := create_invitation(null, cust_id, 'test-ana-y-luis', t + 30);
    reset role;
    p := p || (r->>'error' = 'slug_taken');
    d := d || r::text;

    -- ================================================================ 5
    n := n || text 'invalid slug rejected';
    perform set_config('role', 'authenticated', true);
    r := create_invitation(null, cust_id, 'Ana Y Luis!', t + 30);
    reset role;
    p := p || (r->>'error' = 'invalid_input');
    d := d || r::text;

    -- ================================================================ 6
    n := n || text 'invitation customer must match order customer';
    begin
      update invitations set customer_id = other_id where id = inv_id;
      ok := false;
    exception when check_violation then ok := true; end;
    p := p || ok;
    d := d || text 'update with foreign customer was accepted';

    -- ================================================================ 7
    n := n || text 'staff cannot delete invitations';
    perform set_config('role', 'authenticated', true);
    begin
      delete from invitations where id = inv_id;
      ok := false;
    exception when insufficient_privilege then ok := true; end;
    reset role;
    p := p || ok;
    d := d || text 'delete was allowed';

    -- ================================================================ 8
    -- Drafts are invisible to the public.
    perform set_config('role', 'anon', true);
    r := invitation_public('test-ana-y-luis');
    reset role;
    n := n || text 'draft is not_found publicly';
    p := p || (r->>'error' = 'not_found');
    d := d || r::text;

    -- ================================================================ 9
    -- Couple adds parties; 8-digit phone normalised to 505.
    perform set_config('role', 'anon', true);
    r := invitation_admin_save_party(admin_tok, null, 'Familia Pérez', 4, '8888-1234');
    pid1 := (r->>'id')::uuid;  tok1 := r->>'token';
    r := invitation_admin_save_party(admin_tok, null, 'Tío Juan', 2, null);
    pid2 := (r->>'id')::uuid; tok2 := r->>'token';
    reset role;
    n := n || text 'couple: add parties, phone normalised';
    p := p || (pid1 is not null and pid2 is not null and length(tok1) = 22
               and (select phone = '50588881234' from invitation_parties where id = pid1));
    d := d || r::text;

    -- ================================================================ 10
    n := n || text 'couple: wrong admin token is not_found';
    perform set_config('role', 'anon', true);
    r := invitation_admin_save_party('nope', null, 'X', 1, null);
    reset role;
    p := p || (r->>'error' = 'not_found');
    d := d || r::text;

    -- ================================================================ 11
    n := n || text 'couple: invalid seats rejected';
    perform set_config('role', 'anon', true);
    r := invitation_admin_save_party(admin_tok, null, 'X', 0, null);
    reset role;
    p := p || (r->>'error' = 'invalid_seats');
    d := d || r::text;

    -- ================================================================ 12
    -- Publish, then the public payload leaks nothing private.
    perform set_config('role', 'anon', true);
    r := invitation_admin_update(admin_tok, '{"v":1,"couple":"Ana & Luis"}'::jsonb, t + 20, true);
    r := invitation_public('test-ana-y-luis');
    reset role;
    txt := r::text;
    n := n || text 'published: public payload has no tokens or guests';
    p := p || ((r->>'ok')::boolean and (r#>>'{invitation,rsvp_open}')::boolean
               and position(admin_tok in txt) = 0 and position(tok1 in txt) = 0
               and position('Pérez' in txt) = 0 and position('50588881234' in txt) = 0);
    d := d || txt;

    -- ================================================================ 13
    n := n || text 'party page: shows only its own party';
    perform set_config('role', 'anon', true);
    r := invitation_party('test-ana-y-luis', tok1);
    reset role;
    txt := r::text;
    p := p || (r#>>'{party,name}' = 'Familia Pérez' and (r#>>'{party,seats_allowed}')::int = 4
               and position('Tío Juan' in txt) = 0 and position(tok1 in txt) = 0
               and position(admin_tok in txt) = 0);
    d := d || txt;

    -- ================================================================ 14
    n := n || text 'party token under another slug is not_found';
    insert into invitations (customer_id, slug, event_date, status)
      values (other_id, 'test-otra-boda', t + 40, 'published');
    perform set_config('role', 'anon', true);
    r := invitation_party('test-otra-boda', tok1);
    reset role;
    p := p || (r->>'error' = 'not_found');
    d := d || r::text;

    -- ================================================================ 15
    n := n || text 'rendering the page does not mark it opened; mark_opened does';
    select (opened_at is null) into ok from invitation_parties where id = pid1;
    perform set_config('role', 'anon', true);
    perform invitation_mark_opened(tok1);
    reset role;
    p := p || (ok and (select opened_at is not null from invitation_parties where id = pid1));
    d := d || text 'opened_at not as expected';

    -- ================================================================ 16
    n := n || text 'rsvp: more seats than allowed rejected';
    perform set_config('role', 'anon', true);
    r := invitation_submit_rsvp('test-ana-y-luis', tok1, true, 5);
    reset role;
    p := p || (r->>'error' = 'invalid_seats' and (r->>'seats_allowed')::int = 4);
    d := d || r::text;

    -- ================================================================ 17
    n := n || text 'rsvp: yes with 3 counts in headcount';
    perform set_config('role', 'anon', true);
    r := invitation_submit_rsvp('test-ana-y-luis', tok1, true, 3, '  vegetariano ', null);
    reset role;
    p := p || ((r->>'ok')::boolean and (select seats_confirmed = 3 and parties_attending = 1
                 and parties_pending = 1 and seats_pending = 2 and seats_allowed = 6
               from invitation_headcount where invitation_id = inv_id)
               and (select dietary_notes = 'vegetariano' from invitation_party_status where party_id = pid1));
    d := d || (select to_jsonb(h)::text from invitation_headcount h where invitation_id = inv_id);

    -- ================================================================ 18
    n := n || text 'rsvp: latest answer wins (changed to no)';
    perform set_config('role', 'anon', true);
    r := invitation_submit_rsvp('test-ana-y-luis', tok1, false, 3);
    reset role;
    p := p || ((r->>'seats_confirmed')::int = 0 and (select seats_confirmed = 0 and parties_declined = 1
               from invitation_headcount where invitation_id = inv_id)
               and (select count(*) = 2 from invitation_rsvps where party_id = pid1));
    d := d || (select to_jsonb(h)::text from invitation_headcount h where invitation_id = inv_id);

    -- ================================================================ 19
    n := n || text 'couple: admin view lists parties and headcount';
    perform set_config('role', 'anon', true);
    r := invitation_admin(admin_tok);
    reset role;
    p := p || (jsonb_array_length(r->'parties') = 2 and (r#>>'{headcount,parties_declined}')::int = 1);
    d := d || r::text;

    -- ================================================================ 20
    n := n || text 'rsvp: rate limited after 5 a minute';
    perform set_config('role', 'anon', true);
    for i in 1..4 loop
      r := invitation_submit_rsvp('test-ana-y-luis', tok2, true, 1);
    end loop;
    r := invitation_submit_rsvp('test-ana-y-luis', tok2, true, 1);  -- 5th: ok
    ok := (r->>'ok')::boolean;
    r := invitation_submit_rsvp('test-ana-y-luis', tok2, true, 1);  -- 6th
    reset role;
    p := p || (ok and r->>'error' = 'rate_limited');
    d := d || r::text;

    -- ================================================================ 21
    n := n || text 'rsvp: closed after the deadline';
    update invitations set event_date = t - 1, rsvp_deadline = t - 2 where id = inv_id;
    perform set_config('role', 'anon', true);
    r := invitation_submit_rsvp('test-ana-y-luis', tok1, true, 1);
    txt := invitation_public('test-ana-y-luis')#>>'{invitation,rsvp_open}';
    reset role;
    p := p || (r->>'error' = 'rsvp_closed' and txt = 'false');
    d := d || r::text;

    -- ================================================================ 22
    n := n || text 'couple can still record a phone answer after the deadline';
    perform set_config('role', 'anon', true);
    r := invitation_admin_record_rsvp(admin_tok, pid1, true, 2);
    reset role;
    p := p || ((r->>'ok')::boolean
               and (select source = 'couple' from invitation_rsvps where party_id = pid1
                    order by created_at desc, id desc limit 1));
    d := d || r::text;
    update invitations set event_date = t + 30, rsvp_deadline = t + 20 where id = inv_id;

    -- ================================================================ 23
    n := n || text 'removed party disappears and cannot answer';
    perform set_config('role', 'anon', true);
    r := invitation_admin_remove_party(admin_tok, pid2);
    ok := (r->>'ok')::boolean;
    r := invitation_party('test-ana-y-luis', tok2);
    txt := invitation_submit_rsvp('test-ana-y-luis', tok2, true, 1)->>'error';
    reset role;
    p := p || (ok and r->>'error' = 'not_found' and txt = 'not_found'
               and (select parties = 1 from invitation_headcount where invitation_id = inv_id)
               and exists (select 1 from invitation_parties where id = pid2));  -- soft
    d := d || r::text;

    -- ================================================================ 24
    n := n || text 'archived invitation is read-only for the couple and hidden publicly';
    update invitations set status = 'archived' where id = inv_id;
    perform set_config('role', 'anon', true);
    r := invitation_admin_save_party(admin_tok, null, 'Tarde', 1, null);
    txt := invitation_public('test-ana-y-luis')->>'error';
    reset role;
    p := p || (r->>'error' = 'archived' and txt = 'not_found');
    d := d || r::text;

    -- ================================================================ 25
    n := n || text 'staff cannot rewrite an RSVP';
    perform set_config('role', 'authenticated', true);
    begin
      update invitation_rsvps set seats_confirmed = 9 where party_id = pid1;
      ok := false;
    exception when insufficient_privilege then ok := true; end;
    reset role;
    p := p || ok;
    d := d || text 'update on invitation_rsvps was allowed';

    raise exception 'tests_rollback' using errcode = 'P0001';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'tests_rollback' then raise; end if;
  end;

  reset role;
  return query select * from unnest(n, p, d);
end;
$$;

revoke all on function tests.invitations_suite() from public, anon, authenticated;
