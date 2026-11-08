-- Linter 0011: pin search_path on the invitation helpers that lacked it.
alter function invitation_check_order_customer()   set search_path = public;
alter function invitation_public_json(invitations) set search_path = public;
alter function business_today()                    set search_path = public;
