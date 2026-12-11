-- ============================================================================
-- Brief 06 — invitation themes.
--
-- "clasico" stays the default (the column default, and what staff create).
-- "rustico" is the second design: hacienda / kraft / terracotta.
-- "minimal" and "floral" remain allowed, reserved for future designs.
--
-- The couple picks the theme from /mi-boda, so they get a narrow function for
-- it rather than a theme argument bolted onto invitation_admin_update.
-- ============================================================================

alter table invitations drop constraint if exists invitations_theme_check;
alter table invitations add constraint invitations_theme_check
  check (theme in ('clasico', 'rustico', 'minimal', 'floral'));

create or replace function invitation_admin_set_theme(p_admin_token text, p_theme text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i invitations := invitation_by_admin_token(p_admin_token);
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if i.status = 'archived' then
    return jsonb_build_object('ok', false, 'error', 'archived');
  end if;
  -- Only designs that actually exist in the app; the constraint above also
  -- allows names reserved for later.
  if p_theme not in ('clasico', 'rustico') then
    return jsonb_build_object('ok', false, 'error', 'invalid_theme');
  end if;
  update invitations set theme = p_theme where id = i.id;
  return jsonb_build_object('ok', true, 'theme', p_theme);
end;
$$;

revoke all on function invitation_admin_set_theme(text, text) from public;
grant execute on function invitation_admin_set_theme(text, text) to anon, authenticated;
