const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sourceRoot = process.argv[2] || 'C:\\Users\\frede\\castlevania-media';
const destRoot = process.argv[3] || 'C:\\Users\\frede\\castlevania-media-clean';

const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const videoExts = new Set(['.mp4', '.mov', '.m4v', '.avi', '.webm']);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(file));
  return hash.digest('hex');
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function folderManifest(dir) {
  return walkFiles(dir)
    .map(file => ({
      rel: path.relative(dir, file).replace(/\\/g, '/'),
      size: fs.statSync(file).size,
      hash: sha256(file)
    }))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

function manifestKey(manifest) {
  return JSON.stringify(manifest);
}

function slugify(text) {
  return String(text || 'Untitled')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80) || 'Untitled';
}

function titleFromSlug(slug) {
  return slug.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
}

function parseShotFolder(name) {
  const conflictMatch = name.match(/^(.*)_conflict_(\d+)$/);
  const withoutConflict = conflictMatch ? conflictMatch[1] : name;
  const match = withoutConflict.match(/^(\d+)[a-z]?_(.+?)(?:_([0-9a-f]{8}))?$/i);
  if (!match) {
    return {
      originalNumber: 9999,
      baseTitle: titleFromSlug(withoutConflict),
      originalId: null,
      isConflict: Boolean(conflictMatch),
      conflictId: conflictMatch?.[2] || null
    };
  }
  return {
    originalNumber: parseInt(match[1], 10),
    baseTitle: titleFromSlug(match[2]),
    originalId: match[3] || null,
    isConflict: Boolean(conflictMatch),
    conflictId: conflictMatch?.[2] || null
  };
}

function stableId(seed, used) {
  let i = 0;
  while (true) {
    const id = crypto.createHash('sha1').update(`${seed}:${i}`).digest('hex').slice(0, 8);
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
    i++;
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcFull = path.join(src, entry.name);
    const destFull = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcFull, destFull);
    else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destFull), { recursive: true });
      fs.copyFileSync(srcFull, destFull);
    }
  }
}

function ensureVersionedShotFolder(shotDir) {
  const hasVersion = fs.existsSync(shotDir) && fs.readdirSync(shotDir, { withFileTypes: true })
    .some(entry => entry.isDirectory() && /^v\d{2}$/i.test(entry.name));
  if (hasVersion) return;

  const v01 = path.join(shotDir, 'v01');
  const legacyImages = path.join(shotDir, 'images');
  const legacyVideos = path.join(shotDir, 'videos');
  if (fs.existsSync(legacyImages)) fs.renameSync(legacyImages, path.join(v01, 'images'));
  if (fs.existsSync(legacyVideos)) fs.renameSync(legacyVideos, path.join(v01, 'videos'));
  fs.mkdirSync(path.join(v01, 'images'), { recursive: true });
  fs.mkdirSync(path.join(v01, 'videos'), { recursive: true });
}

function findThumbnail(folderName, shotDir, preferredOldPath) {
  if (preferredOldPath) {
    const oldFile = path.basename(preferredOldPath);
    const found = walkFiles(shotDir).find(file => path.basename(file) === oldFile);
    if (found && imageExts.has(path.extname(found).toLowerCase())) {
      return `shots/${folderName}/${path.relative(shotDir, found).replace(/\\/g, '/')}`;
    }
  }

  const images = walkFiles(shotDir)
    .filter(file => imageExts.has(path.extname(file).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  if (!images[0]) return null;
  return `shots/${folderName}/${path.relative(shotDir, images[0]).replace(/\\/g, '/')}`;
}

function copyProjectSideData(source, dest) {
  for (const name of ['characters', 'locations', 'objects']) {
    const src = path.join(source, name);
    if (fs.existsSync(src)) copyDir(src, path.join(dest, name));
    else fs.mkdirSync(path.join(dest, name), { recursive: true });
  }

  for (const file of ['characters-data.json', 'locations-data.json', 'objects-data.json', 'shares.json']) {
    const src = path.join(source, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, file));
  }
}

function main() {
  const source = path.resolve(sourceRoot);
  const dest = path.resolve(destRoot);
  const shotsSource = path.join(source, 'shots');
  if (!fs.existsSync(path.join(source, 'storyboard-data.json'))) {
    throw new Error(`Missing storyboard-data.json in ${source}`);
  }
  if (!fs.existsSync(shotsSource)) {
    throw new Error(`Missing shots folder in ${source}`);
  }
  if (fs.existsSync(dest)) {
    throw new Error(`Destination already exists: ${dest}`);
  }

  const sourceStoryboard = readJson(path.join(source, 'storyboard-data.json'), { cards: [], gridConfig: {} });
  const oldCardsByFolder = new Map((sourceStoryboard.cards || []).map(card => [card.folderName, card]));

  fs.mkdirSync(dest, { recursive: true });
  fs.mkdirSync(path.join(dest, 'shots'), { recursive: true });
  copyProjectSideData(source, dest);

  const allShotDirs = fs.readdirSync(shotsSource, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => {
      const parsed = parseShotFolder(entry.name);
      const full = path.join(shotsSource, entry.name);
      const manifest = folderManifest(full);
      return {
        name: entry.name,
        full,
        parsed,
        manifest,
        manifestKey: manifestKey(manifest),
        bytes: manifest.reduce((sum, file) => sum + file.size, 0)
      };
    });

  const duplicateGroups = new Map();
  for (const shot of allShotDirs) {
    if (!duplicateGroups.has(shot.manifestKey)) duplicateGroups.set(shot.manifestKey, []);
    duplicateGroups.get(shot.manifestKey).push(shot);
  }

  const skippedDuplicates = [];
  const shotDirs = [];
  for (const group of duplicateGroups.values()) {
    group.sort((a, b) =>
      Number(a.parsed.isConflict) - Number(b.parsed.isConflict) ||
      a.parsed.originalNumber - b.parsed.originalNumber ||
      a.name.localeCompare(b.name)
    );
    const keeper = group[0];
    shotDirs.push(keeper);
    for (const duplicate of group.slice(1)) {
      skippedDuplicates.push({
        folder: duplicate.name,
        duplicateOf: keeper.name,
        bytes: duplicate.bytes,
        files: duplicate.manifest.length
      });
    }
  }

  shotDirs.sort((a, b) =>
    a.parsed.originalNumber - b.parsed.originalNumber ||
    Number(a.parsed.isConflict) - Number(b.parsed.isConflict) ||
    a.name.localeCompare(b.name)
  );

  const seenManifests = new Map();
  const usedIds = new Set();
  const titleCounts = new Map();
  const conflictCounts = new Map();
  const cards = [];

  for (const shot of shotDirs) {
    seenManifests.set(shot.manifestKey, shot.name);

    const baseTitle = oldCardsByFolder.get(shot.name)?.title || shot.parsed.baseTitle;
    const titleKey = baseTitle.toLowerCase();
    let title;
    let titleCount = (titleCounts.get(titleKey) || 0) + 1;
    if (shot.parsed.isConflict) {
      const conflictCount = (conflictCounts.get(titleKey) || 0) + 1;
      conflictCounts.set(titleKey, conflictCount);
      title = `${baseTitle} Conflict ${conflictCount}`;
      titleCounts.set(titleKey, titleCount);
    } else {
      titleCounts.set(titleKey, titleCount);
      title = titleCount === 1 ? baseTitle : `${baseTitle} ${titleCount}`;
    }

    let id;
    if (shot.parsed.originalId && !usedIds.has(shot.parsed.originalId) && titleCount === 1) {
      id = shot.parsed.originalId;
      usedIds.add(id);
    } else {
      id = stableId(shot.name, usedIds);
    }

    const gridPosition = cards.length + 1;
    const folderName = `${String(gridPosition).padStart(3, '0')}_${slugify(title)}_${id}`;
    const destShotDir = path.join(dest, 'shots', folderName);
    copyDir(shot.full, destShotDir);
    ensureVersionedShotFolder(destShotDir);

    const oldCard = oldCardsByFolder.get(shot.name) || {};
    const thumbnailPath = findThumbnail(folderName, destShotDir, oldCard.thumbnailPath);
    const now = new Date().toISOString();
    const card = {
      id,
      title,
      gridPosition,
      status: oldCard.status || 'draft',
      thumbnailPath,
      folderName,
      createdAt: oldCard.createdAt || now,
      updatedAt: oldCard.updatedAt || now
    };
    if (oldCard.thumbnailOffsetY !== undefined) card.thumbnailOffsetY = oldCard.thumbnailOffsetY;
    cards.push(card);
  }

  const storyboard = {
    version: 1,
    gridConfig: {
      ...(sourceStoryboard.gridConfig || {}),
      columns: sourceStoryboard.gridConfig?.columns || 8,
      layout: 'fixed',
      totalSlots: cards.length,
      showStatus: sourceStoryboard.gridConfig?.showStatus ?? false
    },
    cards
  };

  fs.writeFileSync(path.join(dest, 'storyboard-data.json'), JSON.stringify(storyboard, null, 2));
  fs.writeFileSync(path.join(dest, 'migration-report.json'), JSON.stringify({
    source,
    destination: dest,
    createdAt: new Date().toISOString(),
    sourceShotFolders: allShotDirs.length,
    selectedUniqueShotFolders: shotDirs.length,
    outputCards: cards.length,
    skippedDuplicates
  }, null, 2));

  console.log(JSON.stringify({
    source,
    destination: dest,
    sourceShotFolders: allShotDirs.length,
    selectedUniqueShotFolders: shotDirs.length,
    outputCards: cards.length,
    skippedDuplicateFolders: skippedDuplicates.length,
    bytesCopiedApprox: shotDirs.reduce((sum, shot) => sum + shot.bytes, 0)
  }, null, 2));
}

main();
