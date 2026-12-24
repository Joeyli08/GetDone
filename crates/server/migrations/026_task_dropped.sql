-- A task given up rather than done: ended, `done_at` being when. Superseded by 092_trash.sql, which puts it in the recycle bin (docs/design.md#回收站).
ALTER TABLE tasks ADD COLUMN dropped INTEGER NOT NULL DEFAULT 0 CHECK (dropped IN (0, 1) AND (dropped = 0 OR done_at IS NOT NULL));
