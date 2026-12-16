"use client";

import { useRef, useState, useTransition } from "react";
import { importHomeContent } from "@/actions/home-content";

const btn = "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-field)] px-4 text-sm font-semibold disabled:opacity-60";

/** Download this site's homepage statistics + work videos as a JSON file, or import such a file from another copy of the site. */
export function HomeContentTransfer() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function onImport() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setResult({ ok: false, text: "Choose a JSON file first." });
    if (!window.confirm("Replace this site's homepage statistics and work videos with the ones in this file? The rest of the homepage is not changed.")) return;
    start(async () => {
      const text = await file.text();
      const r = await importHomeContent(text);
      setResult(r.ok ? { ok: true, text: r.message ?? "Imported." } : { ok: false, text: r.error });
      if (r.ok) {
        // Reload the whole page so every field in the homepage form above shows the imported values;
        // otherwise pressing "Save homepage" afterwards could overwrite the import with the old values.
        setTimeout(() => window.location.reload(), 1500);
      }
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Move the homepage <strong>statistics</strong>, <strong>work videos</strong> and <strong>hidden team members</strong> from one copy of the site to
        another (for example from your computer to the live site). Download the file on one site, then import it on the other. Nothing else is changed.
        Video files in <code>public/images/video</code> must be deployed first; videos uploaded in Admin cannot be moved this way.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a href="/api/admin/home-content" className={`${btn} border border-forest-900 text-forest-900 hover:bg-forest-50`} download>
          Download JSON
        </a>
        <label className={`${btn} cursor-pointer border border-line bg-paper text-forest-900 hover:bg-forest-50`}>
          {fileName || "Choose JSON file…"}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              setFileName(e.target.files?.[0]?.name ?? "");
              setResult(null);
            }}
          />
        </label>
        <button type="button" onClick={onImport} disabled={pending || !fileName} className={`${btn} bg-forest-900 text-white hover:bg-forest-800`}>
          {pending ? "Importing…" : "Import"}
        </button>
      </div>
      {result && (
        <p role="status" className={`text-sm font-semibold ${result.ok ? "text-forest-700" : "text-danger"}`}>
          {result.text}
        </p>
      )}
    </div>
  );
}
