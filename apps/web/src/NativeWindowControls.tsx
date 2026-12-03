import { Minus, X } from "lucide-react";
import { useState } from "react";
export function NativeWindowControls() {
  const [error, setError] = useState("");
  if (!window.timoza) return null;
  const act = (action: "minimize" | "hide") => { setError(""); void window.timoza!.windowControl(action).catch(() => setError("Window control is unavailable. Use the tray to show TIMOZA.")); };
  return <div className="native-window-controls"><button aria-label="Minimize TIMOZA window" title="Minimize" onClick={() => act("minimize")}><Minus size={17} /></button><button aria-label="Hide TIMOZA window" title="Close to tray" onClick={() => act("hide")}><X size={18} /></button>{error && <span role="alert">{error}</span>}</div>;
}
