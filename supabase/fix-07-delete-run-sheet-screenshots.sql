-- Run once in Supabase > SQL Editor, AFTER emptying the "run-sheets" bucket:
--   Supabase > Storage > run-sheets > tick the box at the top to select everything > Delete.
-- (Supabase doesn't let SQL delete stored files, so that part is done in the Storage screen.)
-- From now on the app never saves run sheet screenshots: it reads them, then drops them.
-- This clears the old links so no claim points at a deleted picture.
update public.claims set screenshot_path = null where screenshot_path is not null;
