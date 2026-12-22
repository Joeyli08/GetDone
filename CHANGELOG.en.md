# Changelog

A section for each release, the latest first, the same as [CHANGELOG.md](CHANGELOG.md) in Chinese.

## 1.2.0 · 2026-12-22

### New features

#### Apps

- Tap the app version in Settings → About to check for updates; installers are downloaded from GitHub Releases.

### Improvements

#### Tasks

- Completed items in all lists now appear in a separate section, styled like the date folds.
- Subtasks are no longer shown in list rows; open an item to see them, with the subtask area the same width as Description and Attachments.
- Removed the Ready state, and folder counts now say To-do.

#### Appearance

- Default to the Glass theme, light scheme and blue accent.

#### Accounts and sync

- Restored automatic sync on launch, resume and timers; the Sync now button moved next to the avatar in Settings.
- Apps of different versions and platforms keep syncing the same data, skipping parts in newer formats instead of stopping.
- WebDAV now defaults to Koofr, Nutstore hints are removed and the password hint reads App password.

#### Apps

- Desktop widgets and the menu bar panel no longer show a sync button.

### Fixes

#### Apps

- Fixed the reversed arrow icons for Import data and Export data in Settings.

## 1.1.0 · 2026-12-22

### Improvements

#### Apps

- Added automated builds and publishing for Android APK and iOS IPA, with installers distributed from GitHub Releases.

## 1.0.1 · 2026-12-22

### New features

#### Tasks

- Added a collapsible completed section to Today.
- Done now folds by year, month and day.
- Added Today and Tomorrow quick due-date buttons between Description and Time in the quick add bar.

#### Accounts and sync

- All main views and lists show sync status and the last sync time below their names.
- Local mode now uses fully manual sync: changes are saved on the device and remain editable offline, and only the sync button reads or uploads drive changes. Launching, resuming, widget refreshes and timers no longer sync automatically.

### Improvements

#### Tasks

- Except in the task index, items show only their planned due date and weekday, without repeat counts, early or late days, completion duration or clock time.
- Removed the "Let agent split the plan" action from task pages.
- The graph switch appears only when "Chain tasks" is enabled in settings.

### Fixes

#### Apps

- Fixed list titles overlapping the back button while scrolling on phones.
- Removed all completion-duration recording, calculation and display code.

## 1.0.0 · 2026-12-22

### New features

#### Tasks

- Added the task index: open it from a task's details to see when it was created, modified and completed, and search or filter by keyword and custom date range.
- Planned now folds by overdue, today, next 7 days and later; daily repeating tasks appear under each completion date in Done.
- Added "Create default lists" in settings to create the common lists with their icons in a fixed order after confirmation.

#### Folders and tags

- All lists, task rows, list pickers, the drawer and detail paths now show only list names without extra icons; the default "Tasks" list uses a house-with-check icon.
- Import and export keep list order, and the settings entry order is now "Import data → Export data → Delete all data".
- "Export data" now lets you choose the destination folder; each app uses the system folder or save-location picker, falling back to a download where the browser has no folder picker.
- Added "Delete all data" in settings to clear created lists, tasks, tags and completion records after confirmation.

### Improvements

#### Tasks

- The quick add bar provides description, date, list, attachment and more settings in the same order everywhere.
- Faster launch and splash animations, which now finish before the home screen appears.
- Refined completion animations, long-press multi-select and list page button layouts.

#### Folders and tags

- Restored the original spacing for custom lists, showing only their names.
- Completed the GetDone branding and "To-do" terminology, removing the original project names, legacy import compatibility and internal identifiers while keeping only the README and LICENSE acknowledgements; all platforms now share one version source.

### Fixes

#### Tasks

- Fixed duplicate list icons in detail paths and the list picker.
- Fixed task numbers and time information showing on the task details page; numbers appear only in task index results, and completed tasks keep their completion time entry.

#### Apps

- Fixed the launch screen occasionally closing before its animation finished.
