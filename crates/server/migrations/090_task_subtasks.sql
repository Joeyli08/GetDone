-- One level of subtasks under a task (docs/design.md#子任务).
ALTER TABLE tasks ADD COLUMN subtasks TEXT CHECK (subtasks IS NULL OR json_valid(subtasks));
