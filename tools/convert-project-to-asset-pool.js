const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sourceRoot = process.argv[2] || 'C:\\Users\\frede\\castlevania-media-clean';
const destRoot = process.argv[3] || 'C:\\Users\\frede\\castlevania-media-clean-assetpool';

const mediaGroups = [
  { mediaType: 'images', type: 'image', exts: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']) },
  { mediaType: 'videos', type: 'video', exts: new Set(['.mp4', '.mov', '.m4v', '.avi', '.webm']) }
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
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

function slugifyForFolder(text) {
  return String(text || 'Untitled')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80) || 'Untitled';
}

function createAssetId(mediaType, seed) {
  const prefix = mediaType === 'images' ? 'img' : 'vid';
  return `${prefix}_${crypto.createHash('sha1').update(seed).digest('hex').slice(0, 8)}`;
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else if (entry.isFile()) copyFile(from, to);
  }
}

function getVersionDirs(shotDir) {
  if (!fs.existsSync(shotDir)) return [];
  return fs.readdirSync(shotDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^v\d{2}$/i.test(entry.name))
    .map(entry => entry.name)
    .sort();
}

function getOrderedMediaFiles(mediaDir, exts) {
  if (!fs.existsSync(mediaDir)) return [];
  const files = fs.readdirSync(mediaDir)
    .filter(file => exts.has(path.extname(file).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  const orderFile = path.join(mediaDir, 'order.json');
  if (!fs.existsSync(orderFile)) return files;

  try {
    const ordered = JSON.parse(fs.readFileSync(orderFile, 'utf8'));
    if (!Array.isArray(ordered)) return files;
    const set = new Set(files);
    return [
      ...ordered.filter(file => set.has(file)),
      ...files.filter(file => !ordered.includes(file))
    ];
  } catch {
    return files;
  }
}

function copyShotControlFiles(srcShotDir, destShotDir) {
  fs.mkdirSync(destShotDir, { recursive: true });
  for (const entry of fs.readdirSync(srcShotDir, { withFileTypes: true })) {
    if (entry.isFile()) {
      copyFile(path.join(srcShotDir, entry.name), path.join(destShotDir, entry.name));
    }
  }
}

function copyVersionControlFiles(srcVersionDir, destVersionDir) {
  fs.mkdirSync(destVersionDir, { recursive: true });
  for (const entry of fs.readdirSync(srcVersionDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name !== 'media.json') {
      copyFile(path.join(srcVersionDir, entry.name), path.join(destVersionDir, entry.name));
    }
  }
}

function main() {
  const source = path.resolve(sourceRoot);
  const dest = path.resolve(destRoot);
  if (!fs.existsSync(path.join(source, 'storyboard-data.json'))) {
    throw new Error(`Missing storyboard-data.json in ${source}`);
  }
  if (fs.existsSync(dest)) {
    throw new Error(`Destination already exists: ${dest}`);
  }

  fs.mkdirSync(dest, { recursive: true });
  fs.mkdirSync(path.join(dest, 'assets', 'images'), { recursive: true });
  fs.mkdirSync(path.join(dest, 'assets', 'videos'), { recursive: true });
  fs.mkdirSync(path.join(dest, 'shots'), { recursive: true });

  for (const name of ['characters', 'locations', 'objects']) {
    copyDir(path.join(source, name), path.join(dest, name));
  }
  for (const file of ['storyboard-data.json', 'characters-data.json', 'locations-data.json', 'objects-data.json', 'shares.json']) {
    const src = path.join(source, file);
    if (fs.existsSync(src)) copyFile(src, path.join(dest, file));
  }

  const storyboard = readJson(path.join(source, 'storyboard-data.json'));
  const outputStoryboard = JSON.parse(JSON.stringify(storyboard));
  const cardsById = new Map(outputStoryboard.cards.map(card => [card.id, card]));
  const summary = {
    source,
    destination: dest,
    createdAt: new Date().toISOString(),
    cards: outputStoryboard.cards.length,
    assetsCreated: 0,
    imagesCreated: 0,
    videosCreated: 0,
    versionsWritten: 0,
    thumbnailUpdates: 0
  };

  for (const sourceCard of storyboard.cards) {
    const card = cardsById.get(sourceCard.id);
    const srcShotDir = path.join(source, 'shots', sourceCard.folderName);
    const destShotDir = path.join(dest, 'shots', sourceCard.folderName);
    if (!fs.existsSync(srcShotDir)) continue;

    copyShotControlFiles(srcShotDir, destShotDir);

    for (const version of getVersionDirs(srcShotDir)) {
      const srcVersionDir = path.join(srcShotDir, version);
      const destVersionDir = path.join(destShotDir, version);
      copyVersionControlFiles(srcVersionDir, destVersionDir);

      const manifest = { images: [], videos: [] };

      for (const group of mediaGroups) {
        const mediaDir = path.join(srcVersionDir, group.mediaType);
        const files = getOrderedMediaFiles(mediaDir, group.exts);
        let iteration = 1;

        for (const originalFilename of files) {
          const sourcePath = path.join(mediaDir, originalFilename);
          const assetId = createAssetId(group.mediaType, `${sourceCard.id}/${version}/${group.mediaType}/${originalFilename}`);
          const ext = path.extname(originalFilename).toLowerCase();
          const assetFilename = `${slugifyForFolder(sourceCard.title)}_${version}_i${String(iteration).padStart(2, '0')}_${assetId}${ext}`;
          const assetDir = path.join(dest, 'assets', group.mediaType, assetId);
          const assetPath = path.join(assetDir, assetFilename);
          const legacyPath = `shots/${sourceCard.folderName}/${version}/${group.mediaType}/${originalFilename}`;
          const stat = fs.statSync(sourcePath);

          copyFile(sourcePath, assetPath);
          writeJson(path.join(assetDir, 'asset.json'), {
            id: assetId,
            type: group.type,
            filename: assetFilename,
            originalFilename,
            shotIdAtImport: sourceCard.id,
            shotTitleAtImport: sourceCard.title,
            versionAtImport: version,
            iteration,
            createdAt: new Date().toISOString(),
            size: stat.size,
            migratedFromLegacy: true,
            legacyOriginalPath: legacyPath
          });
          fs.writeFileSync(path.join(assetDir, 'prompt.md'), '');

          manifest[group.mediaType].push({
            kind: 'asset',
            assetId,
            legacyPath,
            legacyFilename: originalFilename
          });

          const oldThumb = sourceCard.thumbnailPath && sourceCard.thumbnailPath.replace(/\\/g, '/');
          if (group.mediaType === 'images' && oldThumb === legacyPath) {
            card.thumbnailPath = `assets/${group.mediaType}/${assetId}/${assetFilename}`;
            card.updatedAt = new Date().toISOString();
            summary.thumbnailUpdates++;
          }

          summary.assetsCreated++;
          if (group.mediaType === 'images') summary.imagesCreated++;
          if (group.mediaType === 'videos') summary.videosCreated++;
          iteration++;
        }
      }

      writeJson(path.join(destVersionDir, 'media.json'), manifest);
      summary.versionsWritten++;
    }
  }

  writeJson(path.join(dest, 'storyboard-data.json'), outputStoryboard);
  writeJson(path.join(dest, 'asset-pool-migration-report.json'), summary);
  console.log(JSON.stringify(summary, null, 2));
}

main();
