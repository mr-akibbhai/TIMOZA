import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@timoza/ui";
import { useApp } from "./context";

export function CreateNoteButton({ onCreated, disabled = false }: { onCreated?: (id: string) => void; disabled?: boolean }) {
  const { createNote } = useApp();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const id = await createNote();
      onCreated?.(id);
    }
    catch (error) { setError(error instanceof Error ? error.message : "Could not create the note."); }
    finally { pending.current = false; setBusy(false); }
  }

  return <div className="create-note-control">
    <Button disabled={disabled || busy} onClick={() => void create()}><Plus size={17} />{busy ? "Creating…" : "Create New Note"}</Button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
