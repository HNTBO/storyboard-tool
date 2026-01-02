import React, { useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";

async function apiJson(url, options) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`API error ${response.status}: ${text || response.statusText}`);
  }
  return response.json();
}

function slugify(input) {
  return String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function App() {
  const excalidrawRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  const initialData = useMemo(() => ({ elements: [], appState: { collaborators: new Map() }, files: {} }), []);

  async function refreshFiles() {
    const data = await apiJson("/api/files");
    setFiles(data.files ?? []);
  }

  useEffect(() => {
    (async () => {
      try {
        await refreshFiles();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function loadById(id) {
    if (!id) return;
    setActiveId(id);
    setStatus(`Loading "${id}"...`);
    try {
      const data = await apiJson(`/api/files/${encodeURIComponent(id)}`);
      const api = excalidrawRef.current;
      if (api?.updateScene) {
        // Convert files object to array format if needed for addFiles
        const filesObj = data?.files ?? {};
        const filesArray = Array.isArray(filesObj) ? filesObj : Object.values(filesObj);

        api.updateScene({
          elements: data?.elements ?? [],
          appState: { ...data?.appState, collaborators: new Map() },
        });
        if (filesArray.length && api?.addFiles) api.addFiles(filesArray);
      } else {
        setStatus("Loaded, but Excalidraw API not ready yet.");
        return;
      }
      setStatus(`Loaded "${id}".`);
    } catch (error) {
      setStatus(String(error?.message ?? error));
    }
  }

  async function saveCurrent(id) {
    const api = excalidrawRef.current;
    if (!api) return;
    const cleanId = slugify(id);
    if (!cleanId) {
      setStatus("Pick a name first (Save As).");
      return;
    }

    const elements = api.getSceneElements?.() ?? [];
    const appState = api.getAppState?.() ?? {};
    const filesMap = api.getFiles?.() ?? {};

    const payload = { elements, appState, files: filesMap };
    setStatus(`Saving "${cleanId}"...`);
    try {
      await apiJson(`/api/files/${encodeURIComponent(cleanId)}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setActiveId(cleanId);
      await refreshFiles();
      setStatus(`Saved "${cleanId}".`);
    } catch (error) {
      setStatus(String(error?.message ?? error));
    }
  }

  async function saveAs() {
    const name = prompt("Save As: name (letters/numbers, spaces ok)", activeId || "");
    if (name == null) return;
    await saveCurrent(name);
  }

  async function deleteCurrent() {
    if (!activeId) {
      setStatus("Pick a drawing to delete first.");
      return;
    }
    const ok = confirm(`Delete "${activeId}" from the server?`);
    if (!ok) return;
    setStatus(`Deleting "${activeId}"...`);
    try {
      await apiJson(`/api/files/${encodeURIComponent(activeId)}`, { method: "DELETE" });
      const api = excalidrawRef.current;
      if (api?.updateScene) {
        api.updateScene({ elements: [], appState: { collaborators: new Map() } });
      }
      setActiveId("");
      await refreshFiles();
      setStatus("Deleted.");
    } catch (error) {
      setStatus(String(error?.message ?? error));
    }
  }

  async function save() {
    if (!activeId) return saveAs();
    await saveCurrent(activeId);
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <Excalidraw excalidrawAPI={(api) => (excalidrawRef.current = api)} initialData={initialData} />
      </div>
      <div
        style={{
          padding: "8px 12px",
          borderTop: "1px solid #e5e7eb",
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#fafafa",
        }}
      >
        <strong>draw.fmotion.fr</strong>
        <span style={{ opacity: 0.7 }}>•</span>
        <button onClick={save} disabled={loading}>
          Save
        </button>
        <button onClick={saveAs} disabled={loading}>
          Save As…
        </button>
        <button onClick={deleteCurrent} disabled={loading}>
          Delete
        </button>
        <span style={{ opacity: 0.7 }}>•</span>
        <select
          value={activeId}
          onChange={(e) => loadById(e.target.value)}
          disabled={loading}
          style={{ minWidth: 220 }}
        >
          <option value="">Load…</option>
          {files.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
        <button onClick={refreshFiles} disabled={loading}>
          Refresh
        </button>
        <span style={{ marginLeft: "auto", fontSize: 12, opacity: 0.8 }}>{status}</span>
      </div>
    </div>
  );
}
