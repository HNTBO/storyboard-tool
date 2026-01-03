/**
 * Detail Page Logic for Castlevania Storyboard
 */

// State
let shotData = null;
let storyboardData = null;
let shotId = null;
let shareToken = null; // null = admin mode, string = read-only share mode
let refPickerType = null; // 'character', 'location', or 'object'

// Status cycle order
const STATUS_CYCLE = ['draft', 'in-progress', 'approved'];

// DOM Elements
const shotTitle = document.getElementById('shot-title');
const shotPosition = document.getElementById('shot-position');
const shotStatus = document.getElementById('shot-status');
const imagesGallery = document.getElementById('images-gallery');
const videosGallery = document.getElementById('videos-gallery');
const thumbnailSection = document.getElementById('thumbnail-section');
const promptsEditor = document.getElementById('prompts-editor');
const notesEditor = document.getElementById('notes-editor');
const savePromptsBtn = document.getElementById('save-prompts-btn');
const saveNotesBtn = document.getElementById('save-notes-btn');
const promptsIndicator = document.getElementById('prompts-indicator');
const notesIndicator = document.getElementById('notes-indicator');
const folderPath = document.getElementById('folder-path');
const openFolderBtn = document.getElementById('open-folder-btn');
const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightbox-image');
const shotTitleInput = document.getElementById('shot-title-input');

// Debounce timer for auto-save
let promptsSaveTimer = null;
let notesSaveTimer = null;

/**
 * Get asset path with share prefix if in share mode
 * Converts "shots/xxx/images/file.png" to "/share/token/shots/xxx/images/file.png" or "/shots/xxx/images/file.png"
 */
function getAssetPath(relativePath) {
  if (shareToken) {
    return `/share/${shareToken}/${relativePath}`;
  }
  return `/${relativePath}`;
}

/**
 * Initialize the detail page
 */
async function init() {
  Toast.init();
  Loading.init();

  // Get shot ID and share token from URL
  const params = new URLSearchParams(window.location.search);
  shotId = params.get('shot');
  shareToken = params.get('share');

  if (!shotId) {
    Toast.error('No shot specified');
    setTimeout(() => window.location.href = 'storyboard.html', 1500);
    return;
  }

  try {
    Loading.show();

    if (shareToken) {
      // Read-only share mode
      document.body.classList.add('read-only-mode');
      addReadOnlyBanner();

      // Load shot data using share API
      shotData = await API.getSharedShot(shareToken, shotId);
      storyboardData = await API.getSharedStoryboard(shareToken);

      // Update back link to include share token
      const backLink = document.querySelector('.detail-header__back');
      if (backLink) {
        backLink.href = `/share/${shareToken}`;
      }
    } else {
      // Admin mode - load both shot details and storyboard data
      [shotData, storyboardData] = await Promise.all([
        API.getShot(shotId),
        API.getStoryboard()
      ]);
    }

    renderHeader();
    renderImages();
    renderVideos();
    renderEditors();
    renderFolderInfo();
    bindEvents();
  } catch (err) {
    console.error('Failed to load shot:', err);
    Toast.error('Failed to load shot details');
    const redirectUrl = shareToken ? `/share/${shareToken}` : 'storyboard.html';
    setTimeout(() => window.location.href = redirectUrl, 1500);
  } finally {
    Loading.hide();
  }
}

/**
 * Add read-only banner for share views
 */
function addReadOnlyBanner() {
  const banner = document.createElement('div');
  banner.className = 'read-only-banner';
  banner.textContent = 'Viewing in read-only mode';
  document.body.insertBefore(banner, document.body.firstChild);
}

/**
 * Render header with title, position, and status
 */
function renderHeader() {
  shotTitle.textContent = shotData.title;
  shotPosition.textContent = `Position ${shotData.gridPosition}`;

  updateStatusDisplay();
}

/**
 * Update status badge display
 */
function updateStatusDisplay() {
  const statusLabel = shotData.status.replace('-', ' ');
  shotStatus.textContent = statusLabel;
  shotStatus.className = `card__status card__status--${shotData.status}`;
}

/**
 * Render images gallery
 */
function renderImages() {
  if (!shotData.images || shotData.images.length === 0) {
    imagesGallery.innerHTML = `
      <p class="gallery__empty">No images yet. Add images to the shots/${shotId}/images/ folder.</p>
    `;
    thumbnailSection.style.display = 'none';
    return;
  }

  thumbnailSection.style.display = 'block';

  imagesGallery.innerHTML = shotData.images.map(imgPath => {
    const isSelected = shotData.thumbnailPath === imgPath;
    return `
      <div class="gallery__item ${isSelected ? 'selected' : ''}" data-path="${imgPath}" data-type="image">
        <img src="${getAssetPath(imgPath)}" alt="Shot image" loading="lazy">
      </div>
    `;
  }).join('');
}

/**
 * Render videos gallery
 */
function renderVideos() {
  if (!shotData.videos || shotData.videos.length === 0) {
    videosGallery.innerHTML = `
      <p class="gallery__empty">No videos yet. Add videos to the shots/${shotId}/videos/ folder.</p>
    `;
    return;
  }

  videosGallery.innerHTML = shotData.videos.map(vidPath => `
    <div class="gallery__item" data-path="${vidPath}" data-type="video">
      <video src="${getAssetPath(vidPath)}" preload="metadata"></video>
    </div>
  `).join('');
}

/**
 * Render prompts and notes editors
 */
function renderEditors() {
  promptsEditor.value = shotData.prompts || '';
  notesEditor.value = shotData.notes || '';
}

/**
 * Render folder info
 */
function renderFolderInfo() {
  folderPath.textContent = `shots/${shotData.folderName}`;
}

/**
 * Save prompts
 */
async function savePrompts() {
  promptsIndicator.textContent = 'Saving...';
  promptsIndicator.className = 'save-indicator save-indicator--saving';

  try {
    await API.savePrompts(shotId, promptsEditor.value);
    promptsIndicator.textContent = 'Saved';
    promptsIndicator.className = 'save-indicator save-indicator--saved';

    setTimeout(() => {
      promptsIndicator.textContent = '';
    }, 2000);
  } catch (err) {
    console.error('Failed to save prompts:', err);
    Toast.error('Failed to save prompts');
    promptsIndicator.textContent = 'Error';
    promptsIndicator.className = 'save-indicator';
  }
}

/**
 * Save notes
 */
async function saveNotes() {
  notesIndicator.textContent = 'Saving...';
  notesIndicator.className = 'save-indicator save-indicator--saving';

  try {
    await API.saveNotes(shotId, notesEditor.value);
    notesIndicator.textContent = 'Saved';
    notesIndicator.className = 'save-indicator save-indicator--saved';

    setTimeout(() => {
      notesIndicator.textContent = '';
    }, 2000);
  } catch (err) {
    console.error('Failed to save notes:', err);
    Toast.error('Failed to save notes');
    notesIndicator.textContent = 'Error';
    notesIndicator.className = 'save-indicator';
  }
}

/**
 * Set thumbnail for the shot
 */
async function setThumbnail(imagePath) {
  try {
    await API.setThumbnail(shotId, imagePath);
    shotData.thumbnailPath = imagePath;

    // Update UI
    document.querySelectorAll('.gallery__item[data-type="image"]').forEach(item => {
      item.classList.toggle('selected', item.dataset.path === imagePath);
    });

    Toast.success('Thumbnail updated');
  } catch (err) {
    console.error('Failed to set thumbnail:', err);
    Toast.error('Failed to set thumbnail');
  }
}

/**
 * Cycle status
 */
async function cycleStatus() {
  const currentIndex = STATUS_CYCLE.indexOf(shotData.status);
  const nextIndex = (currentIndex + 1) % STATUS_CYCLE.length;
  shotData.status = STATUS_CYCLE[nextIndex];

  // Update in storyboard data
  const card = storyboardData.cards.find(c => c.id === shotId);
  if (card) {
    card.status = shotData.status;
    card.updatedAt = new Date().toISOString();
  }

  updateStatusDisplay();

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save status:', err);
    Toast.error('Failed to update status');
  }
}

/**
 * Start editing the title
 */
function startTitleEdit() {
  shotTitle.style.display = 'none';
  shotTitleInput.style.display = 'block';
  shotTitleInput.value = shotData.title;
  shotTitleInput.focus();
  shotTitleInput.select();
}

/**
 * Save the title edit
 */
async function saveTitleEdit() {
  const newTitle = shotTitleInput.value.trim();

  if (!newTitle) {
    // Revert if empty
    shotTitleInput.style.display = 'none';
    shotTitle.style.display = 'block';
    return;
  }

  if (newTitle === shotData.title) {
    // No change
    shotTitleInput.style.display = 'none';
    shotTitle.style.display = 'block';
    return;
  }

  // Update UI
  shotTitle.textContent = newTitle;
  shotTitleInput.style.display = 'none';
  shotTitle.style.display = 'block';

  // Save to server (also updates markdown files and renames folder)
  try {
    const response = await API.updateTitle(shotId, newTitle);

    // Update local data with new folderName from server
    shotData.title = newTitle;
    if (response.folderName) {
      shotData.folderName = response.folderName;
      renderFolderInfo(); // Update the displayed folder path
    }

    const card = storyboardData.cards.find(c => c.id === shotId);
    if (card) {
      card.title = newTitle;
      card.updatedAt = new Date().toISOString();
      if (response.folderName) {
        card.folderName = response.folderName;
      }
    }

    Toast.success('Title updated');
  } catch (err) {
    console.error('Failed to save title:', err);
    Toast.error('Failed to save title');
  }
}

/**
 * Cancel title edit
 */
function cancelTitleEdit() {
  shotTitleInput.style.display = 'none';
  shotTitle.style.display = 'block';
}

/**
 * Open lightbox for image
 */
function openLightbox(imagePath) {
  lightboxImage.src = getAssetPath(imagePath);
  lightbox.classList.add('active');
}

/**
 * Close lightbox
 */
function closeLightbox() {
  lightbox.classList.remove('active');
  lightboxImage.src = '';
}

/**
 * Setup drag and drop for a gallery
 */
function setupDragDrop(gallery, type) {
  // Prevent default drag behaviors on the whole document
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  // Highlight drop zone
  ['dragenter', 'dragover'].forEach(eventName => {
    gallery.addEventListener(eventName, () => {
      gallery.classList.add('gallery--dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, () => {
      gallery.classList.remove('gallery--dragover');
    });
  });

  // Handle drop
  gallery.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files];

    if (files.length === 0) return;

    // Filter by type
    const validExtensions = type === 'images'
      ? ['.png', '.jpg', '.jpeg', '.webp', '.gif']
      : ['.mp4', '.webm', '.mov'];

    const validFiles = files.filter(f => {
      const ext = '.' + f.name.split('.').pop().toLowerCase();
      return validExtensions.includes(ext);
    });

    if (validFiles.length === 0) {
      Toast.error(`No valid ${type} files found`);
      return;
    }

    if (validFiles.length !== files.length) {
      Toast.show(`Skipped ${files.length - validFiles.length} invalid files`, 'info');
    }

    await uploadFiles(validFiles, type);
  });
}

/**
 * Upload files and refresh gallery
 */
async function uploadFiles(files, type) {
  try {
    Loading.show();
    Toast.show(`Uploading ${files.length} ${type}...`, 'info');

    const result = await API.uploadFiles(shotId, type, files);

    // Refresh shot data to get new file list
    shotData = await API.getShot(shotId);

    // Re-render the appropriate gallery
    if (type === 'images') {
      renderImages();
      rebindImageEvents();
    } else {
      renderVideos();
      rebindVideoEvents();
    }

    Toast.success(`Uploaded ${result.files.length} ${type}`);
  } catch (err) {
    console.error('Upload failed:', err);
    Toast.error(err.message || 'Upload failed');
  } finally {
    Loading.hide();
  }
}

/**
 * Rebind image gallery events after re-render
 */
function rebindImageEvents() {
  let clickTimer = null;
  let preventSingleClick = false;

  imagesGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    const path = item.dataset.path;

    if (e.ctrlKey || e.metaKey) {
      setThumbnail(path);
      return;
    }

    if (preventSingleClick) {
      preventSingleClick = false;
      return;
    }

    clickTimer = setTimeout(() => {
      openLightbox(path);
    }, 250);
  });

  imagesGallery.addEventListener('dblclick', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    preventSingleClick = true;

    setThumbnail(item.dataset.path);
  });
}

/**
 * Rebind video gallery events after re-render
 */
function rebindVideoEvents() {
  videosGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    const video = item.querySelector('video');
    if (video) {
      if (video.paused) {
        video.play();
      } else {
        video.pause();
      }
    }
  });
}

/**
 * Bind read-only events for share mode (view-only interactions)
 */
function bindReadOnlyEvents() {
  // Image gallery clicks - just open lightbox
  imagesGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;
    openLightbox(item.dataset.path);
  });

  // Video gallery clicks - play video
  videosGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    const video = item.querySelector('video');
    if (video) {
      if (video.paused) {
        video.play();
      } else {
        video.pause();
      }
    }
  });

  // Lightbox close
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) {
      closeLightbox();
    }
  });

  // Escape to close lightbox
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
    }
  });
}

// ============ REFERENCE PICKER ============

/**
 * Open reference picker modal
 */
async function openRefPicker(type) {
  refPickerType = type;
  const modal = document.getElementById('ref-picker-modal');
  const title = document.getElementById('ref-picker-title');
  const list = document.getElementById('ref-picker-list');

  const titles = { character: 'Select Character', location: 'Select Location', object: 'Select Object' };
  const icons = { character: '👤', location: '🏰', object: '📦' };
  title.textContent = titles[type] || 'Select Reference';

  try {
    let data;
    if (type === 'character') {
      data = await API.getCharacters();
    } else if (type === 'location') {
      data = await API.getLocations();
    } else if (type === 'object') {
      data = await API.getObjects();
    }

    if (!data.items || data.items.length === 0) {
      list.innerHTML = `<p class="ref-picker-empty">No ${type}s found. Create some first!</p>`;
    } else {
      const icon = icons[type] || '📦';
      list.innerHTML = data.items.map(item => `
        <div class="ref-picker-item" data-id="${item.id}" data-name="${item.name}">
          ${item.thumbnailPath 
            ? `<img class="ref-picker-item__thumb" src="/${item.thumbnailPath}" alt="${item.name}">`
            : `<div class="ref-picker-item__icon">${icon}</div>`
          }
          <span class="ref-picker-item__name">${item.name}</span>
        </div>
      `).join('');
    }

    modal.classList.add('active');
  } catch (err) {
    console.error('Failed to load references:', err);
    Toast.error('Failed to load references');
  }
}

/**
 * Close reference picker modal
 */
function closeRefPicker() {
  const modal = document.getElementById('ref-picker-modal');
  modal.classList.remove('active');
  refPickerType = null;
}

/**
 * Insert reference token at cursor position in prompts editor
 */
function insertReference(name) {
  const token = `{{${refPickerType}:${name}}}`;
  const textarea = promptsEditor;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;

  textarea.value = text.substring(0, start) + token + text.substring(end);
  textarea.selectionStart = textarea.selectionEnd = start + token.length;
  textarea.focus();

  closeRefPicker();
  Toast.success(`Inserted ${refPickerType} reference: ${name}`);
}

/**
 * Expand all references in prompts and copy to clipboard
 */
async function expandAndCopy() {
  const text = promptsEditor.value;

  // Find all tokens: {{character:Name}}, {{location:Name}}, or {{object:Name}}
  const tokenRegex = /\{\{(character|location|object):([^}]+)\}\}/g;
  const tokens = [...text.matchAll(tokenRegex)];

  if (tokens.length === 0) {
    // No tokens, just copy as-is
    await navigator.clipboard.writeText(text);
    Toast.success('Copied to clipboard (no references to expand)');
    return;
  }

  try {
    Loading.show();

    // Fetch all unique characters, locations, and objects
    const [charactersData, locationsData, objectsData] = await Promise.all([
      API.getCharacters(),
      API.getLocations(),
      API.getObjects()
    ]);

    // Build lookup maps
    const characterDescriptions = new Map();
    const locationDescriptions = new Map();
    const objectDescriptions = new Map();

    // Fetch descriptions for referenced items
    for (const [, type, name] of tokens) {
      if (type === 'character') {
        const char = charactersData.items.find(c => c.name === name);
        if (char && !characterDescriptions.has(name)) {
          const details = await API.getCharacter(char.id);
          characterDescriptions.set(name, details.description || `[No description for ${name}]`);
        }
      } else if (type === 'location') {
        const loc = locationsData.items.find(l => l.name === name);
        if (loc && !locationDescriptions.has(name)) {
          const details = await API.getLocation(loc.id);
          locationDescriptions.set(name, details.description || `[No description for ${name}]`);
        }
      } else if (type === 'object') {
        const obj = objectsData.items.find(o => o.name === name);
        if (obj && !objectDescriptions.has(name)) {
          const details = await API.getObject(obj.id);
          objectDescriptions.set(name, details.description || `[No description for ${name}]`);
        }
      }
    }

    // Replace tokens with descriptions
    let expandedText = text.replace(tokenRegex, (match, type, name) => {
      if (type === 'character') {
        return characterDescriptions.get(name) || `[Character "${name}" not found]`;
      } else if (type === 'location') {
        return locationDescriptions.get(name) || `[Location "${name}" not found]`;
      } else if (type === 'object') {
        return objectDescriptions.get(name) || `[Object "${name}" not found]`;
      }
      return match;
    });

    await navigator.clipboard.writeText(expandedText);
    Toast.success(`Copied to clipboard (${tokens.length} reference${tokens.length > 1 ? 's' : ''} expanded)`);
  } catch (err) {
    console.error('Failed to expand references:', err);
    Toast.error('Failed to expand references');
  } finally {
    Loading.hide();
  }
}

/**
 * Bind event listeners
 */
function bindEvents() {
  // In share mode, only bind read-only interactions
  if (shareToken) {
    bindReadOnlyEvents();
    return;
  }

  // Setup drag and drop for galleries
  setupDragDrop(imagesGallery, 'images');
  setupDragDrop(videosGallery, 'videos');

  // Save buttons
  savePromptsBtn.addEventListener('click', savePrompts);
  saveNotesBtn.addEventListener('click', saveNotes);

  // Auto-save on blur
  promptsEditor.addEventListener('blur', savePrompts);
  notesEditor.addEventListener('blur', saveNotes);

  // Status cycling
  shotStatus.addEventListener('click', cycleStatus);

  // Reference picker buttons
  const insertCharacterBtn = document.getElementById('insert-character-btn');
  const insertLocationBtn = document.getElementById('insert-location-btn');
  const insertObjectBtn = document.getElementById('insert-object-btn');
  const expandRefsBtn = document.getElementById('expand-refs-btn');
  const closeRefPickerBtn = document.getElementById('close-ref-picker-btn');
  const refPickerModal = document.getElementById('ref-picker-modal');
  const refPickerList = document.getElementById('ref-picker-list');

  if (insertCharacterBtn) {
    insertCharacterBtn.addEventListener('click', () => openRefPicker('character'));
  }
  if (insertLocationBtn) {
    insertLocationBtn.addEventListener('click', () => openRefPicker('location'));
  }
  if (insertObjectBtn) {
    insertObjectBtn.addEventListener('click', () => openRefPicker('object'));
  }
  if (expandRefsBtn) {
    expandRefsBtn.addEventListener('click', expandAndCopy);
  }
  if (closeRefPickerBtn) {
    closeRefPickerBtn.addEventListener('click', closeRefPicker);
  }
  if (refPickerModal) {
    refPickerModal.addEventListener('click', (e) => {
      if (e.target === refPickerModal) {
        closeRefPicker();
      }
    });
  }
  if (refPickerList) {
    refPickerList.addEventListener('click', (e) => {
      const item = e.target.closest('.ref-picker-item');
      if (item) {
        insertReference(item.dataset.name);
      }
    });
  }

  // Title editing
  shotTitle.addEventListener('click', startTitleEdit);
  shotTitleInput.addEventListener('blur', saveTitleEdit);
  shotTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      saveTitleEdit();
    } else if (e.key === 'Escape') {
      cancelTitleEdit();
    }
  });

  // Image gallery clicks - use timer to distinguish single vs double click
  let clickTimer = null;
  let preventSingleClick = false;

  imagesGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    const path = item.dataset.path;

    // Ctrl/Cmd + click to set thumbnail immediately
    if (e.ctrlKey || e.metaKey) {
      setThumbnail(path);
      return;
    }

    // Wait to see if it's a double-click
    if (preventSingleClick) {
      preventSingleClick = false;
      return;
    }

    clickTimer = setTimeout(() => {
      openLightbox(path);
    }, 250);
  });

  // Double-click to set thumbnail
  imagesGallery.addEventListener('dblclick', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    // Cancel the single-click lightbox
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    preventSingleClick = true;

    setThumbnail(item.dataset.path);
  });

  // Video gallery clicks - play video
  videosGallery.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery__item');
    if (!item) return;

    const video = item.querySelector('video');
    if (video) {
      if (video.paused) {
        video.play();
      } else {
        video.pause();
      }
    }
  });

  // Open folder button
  openFolderBtn.addEventListener('click', () => {
    // This won't actually work in browser - just show a message
    Toast.show('Open your file explorer and navigate to: shots/' + shotData.folderName, 'info', 5000);
  });

  // Lightbox close
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) {
      closeLightbox();
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
    }
    // Ctrl+S to save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      if (document.activeElement === promptsEditor) {
        savePrompts();
      } else if (document.activeElement === notesEditor) {
        saveNotes();
      } else {
        // Save both
        savePrompts();
        saveNotes();
      }
    }
  });
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
