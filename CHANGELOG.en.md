# Changelog

A section for each public release, the latest first; its changes cover everything since the previous release, including test builds in between, which get no section of their own. The same as [CHANGELOG.md](CHANGELOG.md) in Chinese.

## 2.8.7 · 2026-12-29

### Improvements

#### Tasks

- The highlight after adding a task now takes about 0.8 seconds (previously about 1 second): the colour spreads from the circle to fill the row and gathers back in; the 0.3-second unfold is unchanged.

#### Appearance

- Cold start no longer flashes a flat "native" green frame: Android's system splash is transparent and the window background now draws the glass surface and its corner gradients (with the matching plain colours for the Plain and Paper themes), identical to the page's first launch frame so the G animation joins without a jump; also fixes the icon shadow being clipped on the first frame of the launch animation.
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
