import { useState } from "react";
import { Button, Modal } from "@timoza/ui";
import { UNNAMED_NOTE } from "@timoza/utils";
import { useApp } from "./context";

export function CreateNoteButton({ onCreated, disabled = false }: { onCreated?: (id: string) => void; disabled?: boolean }) {
  const { createNote } = useApp();
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <><Button variant="secondary" disabled={disabled} onClick={() => { setName(""); setError(""); setOpen(true); }}>Create New Note</Button>
    <Modal open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }} title="Create New Note" description="This will create a separate note for your tasks.">
      <form onSubmit={(e) => { e.preventDefault(); if (busy) return; setBusy(true); setError("");
        void createNote(name.trim() || UNNAMED_NOTE).then((id) => { setOpen(false); onCreated?.(id); }).catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not create this note")).finally(() => setBusy(false));
      }}><label>Note Name (Optional)<input autoFocus maxLength={80} placeholder="e.g. Personal" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} /></label>
        {error && <p role="alert">{error}</p>}<div className="form-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create Note"}</Button></div>
      </form>
    </Modal></>;
}
