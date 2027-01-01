# Changelog

A section for each public release, the latest first; its changes cover everything since the previous release, including test builds in between, which get no section of their own; a major version covers everything since the previous major version rather than just the incremental changes since the last release. The same as [CHANGELOG.md](CHANGELOG.md) in Chinese.

## 3.0.0 · 2026-12-31

This section covers all changes relative to 2.0.0 (through 2.8.6 and test builds in between), not just the incremental changes since 2.8.6.

### New features

#### Tasks

- Adds a Trash: deleted tasks are kept for 30 days before permanent removal, and can be restored, permanently deleted, or emptied in "Settings › System › Trash". Removes the "Abandon" feature; previously abandoned tasks move to the Trash.
- On phones, task details now open as a draggable bottom sheet that dims the background; the add-task page and detail sheet are slightly translucent (dialogs, menus, and confirmations remain opaque).
- Adds "Copy title" to swipe actions (no write permission needed); adds "By title" sorting and removes the white circle on the sort button; the first long press now enters multi-select and supports drag reordering.

#### Reminders

- The "date-only tasks" option under Reminder settings is now a standalone combined reminder: once enabled, unfinished date-only tasks due today or soon are combined into one notification at the set time — "N tasks due today — open GetDone for details" on the day, or "N tasks coming up — open GetDone for details" in advance (also in Chinese). It no longer writes reminders onto newly created, rescheduled, AI-organized, or agent-created date-only tasks; reminders set on a task itself still fire individually and are neither merged nor replaced.

#### Appearance

- Adds a "Text size" setting: follows the system by default (Android system font size, iOS "Text Size", HarmonyOS system font size), or choose Small / Standard / Large in "Settings → Appearance". Text and row heights scale together immediately on this device only; desktop widgets keep their own text size and reminder cards keep a fixed size.

#### Apps

- Adds a search box to Settings; the tutorial entry now opens the new website tutorial; on first launch after install or upgrade, shows a centered welcome dialog ("Welcome to GetDone", G-blue buttons, only "Get Started" and "Tutorial").
- Plugin API upgraded to 1.6: plugin pages can show numbers, quick entries, or custom panels in the sidebar and the phone's list drawer; authors can add notes below toggles on plugin detail pages; plugins can choose which sidebar entry opens their page, with filters by due date and current folder; cards support SVG drawing and width-based layout, with the HTML limit raised from 4 KB to 16 KB.
- Revamps the website, tutorials, and docs: rewrites the homepage (G and ✓ palette, tagline "记下来，完成它"), adds new Chinese/English tutorials and a personal homepage entry, and unifies the G-blue brand palette; the personal homepage gains project cards and a GetLog introduction page built alongside releases.

#### Accounts and sync

- Importing a backup now also overwrites the nickname and avatar; cloud sync adds "latest snapshot only" with commits after the snapshot loaded in background batches.

### Improvements

#### Tasks

- Adding tasks: the new row expands first, then highlights (color spreads out from the circle across the row and back, following the list's circle color or theme color, about 0.8 s; bulk imports do not expand or highlight per row); removes the "Added…" toast, with undo available in change history; tapping "Today / Tomorrow" highlights the date while keeping input focus and keyboard open, and setting any date highlights it too; the desktop add box moves to the bottom to match mobile, and the menu-bar popover add box stays above the keyboard inside the card with the toast moved above the add box.
- Lists and details: left swipe shows "Delete" and right swipe shows "More", executed only when tapping the revealed text; deletion always asks for confirmation and the toast duration is shortened to 60%; "Remove from Today" only appears in task details; adds separators between tasks in "Today" and makes list separators symmetric; moves "Subtasks" below "Description" and above "Attachments"; completing a dateless task in "Today" defaults its date to today (tap "Keep unchanged" to keep it date-free).
- Android and iOS give a crisp tick haptic when completing, adding, or deleting tasks.
- Subtasks can now be long-pressed to enter multi-select (mark done, mark not done or delete together) and dragged into a new order, like tasks in a list.

#### Reminders

- Adds "Tasks with reminders" under default reminder settings, listing all tasks with their reminders for quick edits or cancellation.

#### Calendar

- The calendar now renders the previous, current and next pages in advance, so swiping sideways moves one continuous strip of pages instead of revealing the new page midway; tapping ‹ › or turning while dragging to an edge also slides the whole page smoothly.
- Fixed the date and reminder picker's month grid, where dates and lunar day labels were squeezed into one line.

#### Appearance

- The launch animation always plays to completion before entering, with the glass theme's base color and gradient on the first frame and matching system splash backgrounds on Android, iOS, and HarmonyOS; the G contracts once, then grows back as the check is drawn; fixes the icon shadow being clipped on the first frame.
- Removes the "floating bottom bar" option from the glass theme; fixes the mobile dark-mode bottom add bar staying light with dark text.
- Renames "Open source URL" to "Open source" in Settings, with translations, search terms, and docs updated; fixes the website homepage background G missing its bar and darker overlap.

#### Apps

- Update checks use GitHub only, with a copyable release URL shown in "About" on timeout; when a new version is found, "About" shows a one-tap copyable download link (Android, desktop, iOS, HarmonyOS), and iOS prompts to download the IPA from GitHub; sharpens the update dialog icon; when connected to a server, each platform fetches its matching package and manifest, showing "Already the latest version on the server" when up to date.
- Settings switches and sliders respond only on the control itself, not the whole row; returning from a subpage restores the previous scroll position; the settings bar fills the bottom of the sidebar.
- Android "Export data" now saves directly to the system Download/GetDone folder; reminder, daily summary, plugin notification, and completion sounds use system ringtone / alert volume on Android and iOS instead of media volume (theme sounds still follow media volume); the long-press "Quick add" shortcut icon changes to a white background with a blue frame and teal plus, compatible with Xiaomi HyperOS, and refreshes stale icon caches on overwrite.
- macOS now ships Apple silicon (arm64) packages only, dropping Intel (x64) DMG and updater bundles; installer filenames include the version number across all platforms and share one signing set.

#### Performance

- Long lists now load 50 items per page and load the next batch near the end, covering "Today", "To-do", "Folders / Reading lists", "Completed", "Search results", and "Trash".

### Fixes

#### Tasks

- Fixes swipe actions feeling sluggish or failing; fixes Android long-press drag reordering being interrupted by pointer cancellation (touch events now drive it); fixes a flash of a line above newly added rows and row jumps when entering batch selection via long press; fixes multi-line titles colliding with the back bar on scroll and a white gap at the bottom of the phone home screen after scrolling.

#### Calendar

- Fixes swiping right anywhere in the iOS calendar view failing to go to the previous month/week; both directions now turn pages normally (no in-app swipe-to-go-back gesture).

#### Appearance

- Fixes the phone task detail sheet looking gray (now as bright as the list page); fixes white square backgrounds on Windows 11 shortcuts and installer icons (now transparent rounded rectangles) and macOS traffic lights covering the sidebar avatar (avatar and search row moved below); fixes the black triangle around the iOS keyboard corner by matching the window background to the page theme.

#### Apps

- Fixes local mode resetting the nickname to "Me" on restart; fixes legacy hidden default reminders based on "Start" / "Available time" still firing; fixes an Android crash after choosing a save location for data export; fixes the quick-add popover input box drifting onto the translucent background; fixes the HarmonyOS update manifest writing the commit count instead of the version code.

## 2.8.6 · 2026-12-29

### Fixes

#### Appearance

- Fixes the icon shadow being clipped on the first frame of the launch animation.

## 2.8.2 · 2026-12-28

### Improvements

#### Tasks

- The highlight after adding a task now takes about 0.8 seconds (previously about 1 second): the colour spreads from the circle to fill the row and gathers back in; the 0.3-second unfold is unchanged.

#### Appearance

- New text size setting: follows the system by default (Android's font size, iOS's Text Size and HarmonyOS's system font size), or can be set to small, standard or large in Settings → Appearance; the whole interface's text and line heights scale together, at once, and the choice is kept on this device. The desktop widget keeps its own text size, and the reminder card stays fixed.

## 2.8.0 · 2026-12-28

### New features

#### Reminders

- Turning on reminders for date-only tasks now sends one combined notification at reminder time instead of one per task: “8 tasks due today” on the day and “8 tasks due soon” for days ahead, with “Open GetDone for details” below (the count follows the number of tasks, and Chinese shows the matching text); reminders set on individual tasks and custom reminders still fire on their own, even at the same time.

### Improvements

#### Tasks

- After adding a task, the new row unfolds first and is then highlighted: the colour spreads out from its circle to fill the row, then gathers back into the circle, in its folder's circle colour (or the theme colour when task colours are off or unset), so it is clear which one was added; a bulk import of many tasks does not expand or highlight each row.
- Adding a task no longer shows the “Added …” snackbar (in quick add, adding a pre- or post-task, adding as-is with AI and the other entry points alike, and regardless of the “snackbars” setting); the new row's expansion and highlight point it out instead, and undo is still available in History.

#### Appearance

- Opening the app now always plays the full splash animation before entering instead of cutting it short when loading finishes; the first frame is the glass theme's background and gradient, the Android, iOS and HarmonyOS system splash screens match it with no jump, and the G draws in a little first, then grows back as the check mark is drawn.

#### Apps

- The macOS app is offered only for Apple silicon (arm64): the Intel (x64) dmg and auto-update package are no longer built, and Intel Macs are no longer supported.

### Fixes

#### Tasks

- Fixed a line flashing above a newly added task as it arrived: the separators and card edges next to the row now wait while it unfolds, then fade in once it is fully open.
- Fixed the pressed row and the other rows jumping when long-pressing a task to start batch actions: on phones the search box, the list/graph switch, the folder description and the buttons beside the title stay in place (only unusable), and on desktop the folder description stays in place and the title and batch tools stay on one line, scrolling sideways in a narrow column instead of wrapping.

#### Appearance

- Fixed the quick add bar at the bottom of the phone staying light frosted with dark text in dark mode: it now uses dark frosted glass with light text.

## 2.6.2 · 2026-12-27

### Fixes

#### Apps

- The done sound on Android and iOS now plays at the ringtone (Android) or alert and system sounds (iOS) volume instead of the media volume, so muting the media volume no longer silences it or changes its loudness; the six built-in sounds are unchanged (the web and desktop still synthesize them with Web Audio), and a theme's sounds still use the media volume.

## 2.6.1 · 2026-12-27

### Fixes

#### Apps

- On Android, reminder, digest and plugin notification sounds now play at the ringtone (ring and notification) volume, so they still sound while the media volume is muted; on iOS the system already plays them at the ringtone and alert volume, not the media volume.
- In the quick add card opened by long-pressing the app icon, the add field is back inside the tinted card above the keyboard instead of hanging out over the dimmed app behind it.
- The long-press “Quick add” shortcut icon is now a white tile with a blue frame and a teal plus in a new drawable, so launchers that only paint the white background of an adaptive-icon shortcut (HyperOS among them) show it, and the cached old icon is refreshed after an update.

## 2.5.0 · 2026-12-26

### Improvements

#### Apps

- Completing a task with no due date on Today now defaults to setting its date to today: the prompt keeps its look and wording, dismissing it without tapping also sets today, and only “Don't change” leaves it unset.
- Android and iOS now play a short, crisp haptic tick when completing, adding or deleting a task.
- Settings › Reminders now has a “Tasks with reminders” row below the defaults; it lists every task with its reminders, and tapping one opens its details to change or clear them.
- In Settings › About, a new version's download address is shown below the version notice on Android, desktop, iOS and HarmonyOS, and tapping it copies it; the version notice's icon is now crisp, without drop shadows.

### Fixes

#### Apps

- Hidden default reminders by a span start or available-from time left over from older accounts no longer apply: setting reminders for date-only tasks to none no longer fires a 09:00 reminder.
- On Android, Export data now saves straight to the system Download/GetDone folder instead of opening the system save picker, and the message afterward says the backup is saved in the system Download/GetDone folder.

## 2.2.4 · 2026-12-25

### Improvements

#### Performance

- Long lists now render 50 items at a time and load the next batch as you scroll near the end, across Today, To Do, folder / reading lists, Completed, search results, and Trash. Expanding, collapsing, and adding tasks stay responsive with thousands of completed items.

### Fixes

#### Appearance

- Windows 11 desktop shortcuts and installer icons now use a transparent rounded-square icon instead of showing a white square behind it.
- On macOS, the window's traffic light buttons no longer cover the profile avatar in the sidebar; the profile row sits below them.

## 2.2.3 · 2026-12-25

### Improvements

#### Tasks

- Tapping Today / Tomorrow in the add bar now highlights the chosen button prominently while keeping the text field focused so the soft keyboard stays up; the date button highlights for any date set.
- Subtasks in task details now sit below the description and above attachments.

## 2.2.1 · 2026-12-24

### Fixes

#### Appearance

- Task details on phones open in a bottom sheet that now stays as bright as the list page behind it instead of looking grey.

## 2.2.0 · 2026-12-24

### New features

#### Tasks

- Added the recycle bin: deleted tasks move there for 30 days and are then permanently deleted; Settings › System › Recycle bin lets you restore, permanently delete or empty it.
- Task details on phones now open in a bottom sheet that can be dragged down, dimming the page behind it.

### Improvements

#### Tasks

- Rows in lists now swipe left for Delete and right for More by default; the action runs when its revealed label is tapped, not on the swipe itself.
- Deleting a task always asks for confirmation first, and snackbars stay visible for 60% as long as before.
- Remove from Today now appears only in task details, not under rows on the Today page.
- Removed the Drop feature with its entries and tool commands; tasks dropped before the upgrade move into the recycle bin.

#### Appearance

- The new task page and task details sheet are now slightly translucent, letting the page behind show through; dialogs, menus and confirmations stay opaque.
- Removed the Floating bottom bar setting from the Glass theme.

#### Apps

- Switches and sliders in Settings are changed only by the control itself; tapping the rest of the row no longer toggles them.
- Returning from a settings subpage now restores the scroll position you left.
- On iOS a newer version now says to download the IPA from GitHub; when connected to a server, Android, iOS, HarmonyOS and desktop apps take the matching installers and update manifests from the server, and say "Up to date with the server" when there is nothing newer.

## 2.1.1 · 2026-12-24

### New features

#### Plugins

- Plugin API 1.6: a plugin's page can show a value and shortcuts in the sidebar and the phone's list drawer, and put a panel of its own there; plugin details can show the author's description under a panel's switch.
- A plugin can say which sidebar item opened its page, and filters can be by due date and by the folder alone.
- A plugin's card can be drawn with SVG and laid out by its width, and a card's HTML can be up to 16 KB, up from 4 KB.

### Improvements

#### Tasks

- Swiping a task has a new action, copy title, which needs no write permission.

## 2.1.0 · 2026-12-24

### Improvements

#### Tasks

- Rows on the Today page are now separated by the same divider as other lists; list dividers are now symmetric, no longer extending under the icons on the right.

## 2.0.2 · 2026-12-24

### Fixes

#### Apps

- Fixed local mode resetting the nickname to "Me" on every start; custom nicknames and nicknames synced through a drive are now kept.

## 2.0.1 · 2026-12-23

### New features

#### Accounts and sync

- Importing a backup now also overwrites the nickname and avatar.

### Improvements

#### Apps

- Update checks now use GitHub only; when GitHub times out, About shows a copyable link to the releases page.
- The settings bar now fills the bottom of the sidebar.

### Fixes

#### Apps

- Fixed the HarmonyOS update manifest reporting a version code that did not match the app package.

## 2.0.0 · 2026-12-23

### New features

#### Tasks

- The list sort menu drops Ready time and renames Due to Due date; a sort direction arrow now sits beside the Tasks heading in lists, ascending by default (earliest first) and switching to descending (latest first) when tapped.
- Newly added tasks unfold and fade in place, while deleted tasks fade and fold away before removal, with the rows below moving smoothly; bulk deletes fold at once.
- Date and Reminder panels remove Start and Ready; reminders keep only the due time.
- The add task box no longer shows time chips above the title; Today and Tomorrow can be tapped again to clear, and the list picker is now a round icon button.

#### Apps

- The Settings home groups items under Data, Provenance, Style, Features and App info, with each group collapsible and each item opening its own page; returning from a subpage restores the previous scroll position.
- Tap the avatar or nickname to change it; sync status moves below the nickname, and the camera badge and Change avatar / Edit nickname entries are removed.
- Add plugin now only offers Install from GitHub and Install from file, with the community list removed.
- Tap the app version in About to check for updates; a new version can be downloaded and saved where you choose, and the Guide link is removed.
- Added a Source code page with the GitHub project link, and a Credits page listing NextTodo and third-party open-source projects.
- Sync now includes nickname and avatar, migrating older local avatars.

### Improvements

#### Tasks

- Weekdays now read Mon through Sun.
- The Today suggestion drawer no longer shows “Add tasks without a due date to Today”, and Done no longer folds by year.
- Delete all data moved to Settings → System.
- Export now creates a file and asks where to save it, opening Downloads by default.

#### Appearance

- Renamed the Default theme to Native, and fixed accent selection jumping to blue instead of the first colour.
- Removed the new-version banner while keeping background checks.

#### Apps

- Installers on every platform now include the version in their filenames and share one signing setup, making direct upgrades easier.
- Saving an APK on Android now uses the system save dialog so the user picks the location.

### Fixes

#### Appearance

- Fixed the launch animation stuttering.

#### Apps

- Fixed the Android crash when choosing a folder to export to.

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
