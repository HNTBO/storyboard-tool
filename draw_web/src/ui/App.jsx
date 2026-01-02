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
  const [barVisible, setBarVisible] = useState(true);

  const initialData = useMemo(() => ({ elements: [], appState: { collaborators: new Map() }, files: {} }), []);

  // Excalidraw-style button
  const btnStyle = {
    background: "#fff",
    border: "1px solid #d4d4d4",
    borderRadius: 8,
    padding: "6px 12px",
    fontSize: 13,
    fontFamily: "Assistant, system-ui, sans-serif",
    cursor: "pointer",
    color: "#1e1e1e",
    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
  };

  const selectStyle = {
    ...btnStyle,
    minWidth: 180,
    padding: "6px 8px",
  };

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
    <div style={{ height: "100%", display: "flex", flexDirection: "column", position: "relative" }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <Excalidraw excalidrawAPI={(api) => (excalidrawRef.current = api)} initialData={initialData} />
      </div>

      {/* Toggle button - Excalidraw island style, bottom left next to zoom/undo */}
      <div
        style={{
          position: "absolute",
          bottom: barVisible ? 52 : 12,
          left: 290,
          zIndex: 4,
          display: "flex",
          alignItems: "center",
          background: "#fff",
          borderRadius: 10,
          boxShadow: "0 0 0 1px rgba(0,0,0,0.05), 0 4px 16px rgba(0,0,0,0.12)",
          padding: "4px",
        }}
      >
        <button
          onClick={() => setBarVisible(!barVisible)}
          style={{
            background: "transparent",
            border: "none",
            borderRadius: 6,
            padding: "6px 10px",
            fontSize: 14,
            fontFamily: "Assistant, system-ui, sans-serif",
            cursor: "pointer",
            color: "#1e1e1e",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
          title={barVisible ? "Hide toolbar" : "Show toolbar"}
        >
          <span style={{ fontSize: 10 }}>{barVisible ? "▼" : "▲"}</span>
          Files
        </button>
      </div>

      {/* Toolbar */}
      {barVisible && (
        <div
          style={{
            padding: "10px 16px",
            borderTop: "1px solid #e4e4e7",
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            background: "#fff",
            boxShadow: "0 -2px 8px rgba(0,0,0,0.04)",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "#6366f1" }}>draw.fmotion.fr</span>
          <button style={btnStyle} onClick={save} disabled={loading}>
            Save
          </button>
          <button style={btnStyle} onClick={saveAs} disabled={loading}>
            Save As…
          </button>
          <button style={{ ...btnStyle, color: "#dc2626" }} onClick={deleteCurrent} disabled={loading}>
            Delete
          </button>
          <select
            value={activeId}
            onChange={(e) => loadById(e.target.value)}
            disabled={loading}
            style={selectStyle}
          >
            <option value="">Load…</option>
            {files.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <button style={btnStyle} onClick={refreshFiles} disabled={loading}>
            ↻
          </button>
          <span style={{ marginLeft: "auto", fontSize: 12, color: "#71717a" }}>{status}</span>
        </div>
      )}
    </div>
  );
}
