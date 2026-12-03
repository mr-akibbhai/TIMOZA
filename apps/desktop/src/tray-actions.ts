// Shared by the real tray and its regression tests.
export function trayWindowActions(show: () => void, exit: () => void) {
  return [{ label: "Show Window", click: show }, { label: "Exit TIMOZA", click: exit }];
}
