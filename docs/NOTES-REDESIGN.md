# TIMOZA notes and task workflow

The shared renderer opens on **Notes** in the browser, Windows application, and Android shell. Create New Note makes an untitled note in one click. The note header has a settings button for renaming or choosing a color and a three-dot button that opens My Tasks. Add Task opens the editor in the note, including in an independent Windows window.

**My Tasks** has four primary views: All Tasks, Upcoming, Completed, and Cancelled. Archived tasks appear under a separate recovery section. Calendar, History, Countdown, Notifications, and Sync remain in Tools. Overview and Settings remain directly accessible. The former Sticky Desk, desktop Widget, Analytics, and category management pages have been retired. Android's native widget integration is separate and retains its existing data and hooks.

## Data compatibility

- The existing task description remains the multiline syllabus. The existing checklist supplies topic IDs and completion state. Short description and the selected syllabus mode are optional fields. Switching modes keeps the other mode's contents. Existing records without a mode can display both kinds of content.
- A custom color is an optional hex value on the existing workspace record. The legacy color remains available as a theme fallback.
- Task editors check the record version before saving. The deadline clock opens a date and time editor for one task. Topic completion uses the existing independent checklist command. Manual Done and automatic expiry continue to use the existing task lifecycle.
- The synchronized tables store these records as JSONB. The existing RPC accepts the optional fields and the local compatibility test exercises that RPC and owner isolation with the current migrations. No hosted migration or configuration change is needed to store these fields.
- Older clients do not understand the optional fields. An older client editing a record can omit fields it does not recognize, so update editing clients together before relying on new colors and short descriptions across devices.
