# Laden

- Plan: https://claude.ai/artifact/Hy4BJ2GxfPgHNDePDxDzUf (roles, screens, schema, phases). The owner writes Georgian.
- UI strings: add every new key to all six files in `src/i18n/locales/` (de is the fallback).
- Catalog texts (items, locations, containers) are translated in the `translations` table, not in i18n files. German `name_de` is always shown.
- Order status and version change only through the SQL functions `submit_order` and `set_order_status`; RLS blocks direct updates.
- New DB changes = a new file in `supabase/migrations/`, never edit an applied migration.
- Routing is HashRouter and Vite `base: './'` so the build runs on GitHub Pages with or without a custom domain.
- Check before pushing: `npm run build` and `npm run lint`.
- No visible groups: a van belongs to one group leader. Each leader has exactly one hidden `groups` row (trigger `leader_group` on profiles keeps it and its name in sync); the UI shows the leader, never groups.
