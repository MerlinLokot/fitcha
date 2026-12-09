import { useState } from "react";
import { attachFiles } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { BugDetails } from "../api/types";

export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const [error, setError] = useState("");
  function add(incoming: FileList) {
    const next = [...files, ...Array.from(incoming)];
    if (next.some(file => !file.size || file.size > 10 * 1024 * 1024 || !/\.(png|jpe?g|log|txt)$/i.test(file.name))) {
      setError("Выберите непустые файлы PNG, JPEG, TXT или LOG размером до 10 МБ каждый");
      return;
    }
    setError("");
    onChange(next);
  }
  return <fieldset className="file-picker" disabled={disabled}
    onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      if (!disabled) add(event.dataTransfer.files);
    }}>
    <legend>Вложения</legend>
    <label>Перетащите или выберите файлы до 10 МБ
      <input type="file" multiple accept=".png,.jpg,.jpeg,.txt,.log" onChange={event => {
        if (event.target.files) add(event.target.files);
        event.target.value = "";
      }} />
    </label>
    {error && <p role="alert" className="field-error">{error}</p>}
    {files.map((file, index) => <div key={index}>{file.name} <button type="button" className="btn btn-link"
      onClick={() => onChange(files.filter((_, i) => i !== index))}>Убрать</button></div>)}
  </fieldset>;
}

export function Attachments({ bug, onSaved }: { bug: BugDetails; onSaved: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      await attachFiles(bug.id, files);
      setFiles([]);
      onSaved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.fields.attachments ?? failure.message : "Не удалось прикрепить файлы");
    } finally { setBusy(false); }
  }
  return <section className="card section">
    <h3>Файлы бага</h3>
    {bug.attachments.length === 0 && <p className="muted">Файлов пока нет</p>}
    {bug.attachments.map(file => <div key={file.id}><a download href={`/api/bugs/${bug.id}/attachments/${file.id}`}>
      {file.name}</a> · {Math.ceil(file.size / 1024)} КБ</div>)}
    {bug.canAttach && <>
      <FilePicker files={files} onChange={setFiles} disabled={busy} />
      <button className="btn btn-secondary" disabled={!files.length || busy} onClick={() => void save()}>Прикрепить</button>
    </>}
    {error && <p role="alert" className="field-error">{error}</p>}
  </section>;
}
