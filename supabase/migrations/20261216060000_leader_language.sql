-- Each group leader has one extra UI language (besides German and English, which everyone has).
-- The leader and all of the leader's vans see only those three. Null = not chosen yet (all languages).
-- Stored on the leader's hidden group, so a van follows whichever leader it belongs to.
alter table public.groups add column if not exists lang text references public.languages(code);
alter table public.groups drop constraint if exists groups_lang_extra;
alter table public.groups add constraint groups_lang_extra check (lang is null or lang not in ('de', 'en'));
