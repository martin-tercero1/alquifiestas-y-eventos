-- "Latest answer wins" orders RSVPs by created_at. now() is the transaction
-- start, so two answers in one transaction tied and the winner was decided by
-- a random uuid. clock_timestamp() is the actual moment of the insert.
alter table invitation_rsvps alter column created_at set default clock_timestamp();
