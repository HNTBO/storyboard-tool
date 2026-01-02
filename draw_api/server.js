import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import express from "express";

const app = express();
app.use(express.json({ limit: "5mb" }));

const port = Number.parseInt(process.env.PORT ?? "3101", 10);
const dataDir = process.env.DATA_DIR ?? "/data";

function sanitizeId(input) {
  const value = String(input ?? "").trim();
  if (!value) return null;
  const safe = value
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return safe || null;
}

function filePathForId(id) {
  return path.join(dataDir, `${id}.json`);
}

async function ensureDataDir() {
  await fs.mkdir(dataDir, { recursive: true });
}

app.get("/health", (_req, res) => res.json({ ok: true }));

app.get("/files", async (_req, res) => {
  await ensureDataDir();
  const entries = await fs.readdir(dataDir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith(".json"))
    .map((e) => e.name.replace(/\.json$/, ""))
    .sort((a, b) => a.localeCompare(b));
  res.json({ files });
});

app.get("/files/:id", async (req, res) => {
  const id = sanitizeId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  const filePath = filePathForId(id);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    res.type("json").send(raw);
  } catch (error) {
    if (error?.code === "ENOENT") return res.status(404).json({ error: "Not found" });
    throw error;
  }
});

app.put("/files/:id", async (req, res) => {
  await ensureDataDir();
  const id = sanitizeId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });

  const payload = req.body;
  if (payload == null || typeof payload !== "object") {
    return res.status(400).json({ error: "Body must be JSON object" });
  }

  const filePath = filePathForId(id);
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  const json = JSON.stringify(payload);
  await fs.writeFile(tmpPath, json, "utf8");
  await fs.rename(tmpPath, filePath);
  res.json({ ok: true, id });
});

app.delete("/files/:id", async (req, res) => {
  const id = sanitizeId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  const filePath = filePathForId(id);
  try {
    await fs.unlink(filePath);
    res.json({ ok: true, id });
  } catch (error) {
    if (error?.code === "ENOENT") return res.status(404).json({ error: "Not found" });
    throw error;
  }
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`draw-api listening on :${port}, dataDir=${dataDir}`);
});
