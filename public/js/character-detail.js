/**
 * Character Detail Page Logic
 */

// State
let characterData = null;
let characterId = null;

// Sortable instance
let imagesSortable = null;

// DOM Elements
const itemName = document.getElementById('item-name');
const itemNameInput = document.getElementById('item-name-input');
const imagesGallery = document.getElementById('images-gallery');
const descriptionDisplay = document.getElementById('description-display');
const descriptionContent = document.getElementById('description-content');
const descriptionEdit = document.getElementById('description-edit');
const descriptionEditor = document.getElementById('description-editor');
const editDescriptionBtn = document.getElementById('edit-description-btn');
const saveDescriptionBtn = document.getElementById('save-description-btn');
const cancelDescriptionBtn = document.getElementById('cancel-description-btn');
const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightbox-image');

/**
 * Initialize the detail page
 */
async function init() {
  Toast.init();
  Loading.init();

  // Get character ID from URL
  const params = new URLSearchParams(window.location.search);
  characterId = params.get('id');

  if (!characterId) {
    Toast.error('No character specified');
    setTimeout(() => window.location.href = 'characters.html', 1500);
    return;
  }

  try {
    Loading.show();
    characterData = await API.getCharacter(characterId);
    renderHeader();
    renderImages();
    renderDescription();
    bindEvents();
  } catch (err) {
    console.error('Failed to load character:', err);
    Toast.error('Failed to load character details');
    setTimeout(() => window.location.href = 'characters.html', 1500);
  } finally {
    Loading.hide();
  }
}

/**
 * Render header with name
 */
function renderHeader() {
  itemName.textContent = characterData.name;
  document.title = `${characterData.name} - Character Details`;
}

/**
 * Render images gallery
 */
function renderImages() {
  if (!characterData.images || characterData.images.length === 0) {
    imagesGallery.innerHTML = `
      <p class="gallery__empty">No images yet. Drag & drop images here.</p>
    `;
    return;
  }

  imagesGallery.innerHTML = characterData.images.map(imgPath => {
    const isSelected = characterData.thumbnailPath === imgPath;
    return `
      <div class="gallery__item ${isSelected ? 'selected' : ''}" data-path="${imgPath}" title="Double-click to set as thumbnail. Ctrl+drag to reorder.">
        <img src="/${imgPath}" alt="Character image" loading="lazy">
        <button class="gallery__item-delete" title="Delete image">&times;</button>
      </div>
    `;
  }).join('');
}

/**
 * Render description in view mode
 */
function renderDescription() {
  const description = characterData.description || '';

  if (!description.trim()) {
    descriptionContent.innerHTML = '<p class="description-display__empty">No description yet. Click Edit to add one.</p>';
  } else {
    descriptionContent.innerHTML = renderMarkdown(description);
  }

  // Make sure we're in view mode
  descriptionDisplay.style.display = 'block';
  descriptionEdit.style.display = 'none';
  editDescriptionBtn.textContent = 'Edit';
}

/**
 * Simple markdown renderer
 */
function renderMarkdown(md) {
  if (!md) return '';

  // Escape HTML first
  let html = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Headers
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

  // Bold and italic
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Code blocks
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');

  // Lists
  html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');

  // Paragraphs - split by double newlines
  html = html.split('\n\n').map(block => {
    block = block.trim();
    if (!block) return '';
    if (block.startsWith('<h') || block.startsWith('<pre>') || block.startsWith('<ul>')) return block;
    return `<p>${block.replace(/\n/g, '<br>')}</p>`;
  }).join('\n');

  return html;
}

/**
 * Enter edit mode
 */
function enterEditMode() {
  descriptionEditor.value = characterData.description || '';
  descriptionDisplay.style.display = 'none';
  descriptionEdit.style.display = 'block';
  editDescriptionBtn.textContent = 'Cancel';
  descriptionEditor.focus();
}

/**
 * Exit edit mode without saving
 */
function exitEditMode() {
  descriptionDisplay.style.display = 'block';
  descriptionEdit.style.display = 'none';
  editDescriptionBtn.textContent = 'Edit';
}

/**
 * Toggle edit mode
 */
function toggleEditMode() {
  if (descriptionEdit.style.display === 'none') {
    enterEditMode();
  } else {
    exitEditMode();
  }
}

/**
 * Delete an image from the character
 */
async function deleteImage(imagePath) {
  const confirmed = await Confirm.show('Are you sure you want to delete this image?', 'Image');
  if (!confirmed) return;

  try {
    Loading.show();
    await API.deleteCharacterImage(characterId, imagePath);

    // Refresh data
    characterData = await API.getCharacter(characterId);
    renderImages();
    rebindImageEvents();

    Toast.success('Image deleted');
  } catch (err) {
    console.error('Failed to delete image:', err);
    Toast.error(err.message || 'Failed to delete image');
  } finally {
    Loading.hide();
  }
}

/**
 * Save description and return to view mode
 */
async function saveDescription() {
  try {
    Loading.show();
    const newDescription = descriptionEditor.value;
    await API.saveCharacterDescription(characterId, newDescription);
    characterData.description = newDescription;
    renderDescription();
    Toast.success('Description saved');
  } catch (err) {
    console.error('Failed to save description:', err);
    Toast.error('Failed to save description');
  } finally {
    Loading.hide();
  }
}

/**
 * Set thumbnail for the character
 */
async function setThumbnail(imagePath) {
  try {
    await API.updateCharacter(characterId, { thumbnailPath: imagePath });
    characterData.thumbnailPath = imagePath;

    // Update UI
    document.querySelectorAll('.gallery__item').forEach(item => {
      item.classList.toggle('selected', item.dataset.path === imagePath);
    });

    Toast.success('Thumbnail updated');
  } catch (err) {
    console.error('Failed to set thumbnail:', err);
    Toast.error('Failed to set thumbnail');
  }
}

/**
 * Start editing the name
 */
function startNameEdit() {
  itemName.style.display = 'none';
  itemNameInput.style.display = 'block';
  itemNameInput.value = characterData.name;
  itemNameInput.focus();
  itemNameInput.select();
}

/**
 * Save the name edit
 */
async function saveNameEdit() {
  const newName = itemNameInput.value.trim();

  if (!newName) {
    itemNameInput.style.display = 'none';
    itemName.style.display = 'block';
    return;
  }

  if (newName === characterData.name) {
    itemNameInput.style.display = 'none';
    itemName.style.display = 'block';
    return;
  }

  itemName.textContent = newName;
  itemNameInput.style.display = 'none';
  itemName.style.display = 'block';

  try {
    const response = await API.updateCharacter(characterId, { name: newName });
    characterData.name = newName;
    if (response.folderName) {
      characterData.folderName = response.folderName;
      renderFolderInfo();
    }
    document.title = `${newName} - Character Details`;
    Toast.success('Name updated');
  } catch (err) {
    console.error('Failed to save name:', err);
    Toast.error('Failed to save name');
  }
}

/**
 * Cancel name edit
 */
function cancelNameEdit() {
  itemNameInput.style.display = 'none';
  itemName.style.display = 'block';
}

/**
 * Open lightbox for image
 */
function openLightbox(imagePath) {
  lightboxImage.src = '/' + imagePath;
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
 * Setup drag and drop for gallery
 */
function setupDragDrop() {
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    imagesGallery.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    imagesGallery.addEventListener(eventName, () => {
      imagesGallery.classList.add('gallery--dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    imagesGallery.addEventListener(eventName, () => {
      imagesGallery.classList.remove('gallery--dragover');
    });
  });

  imagesGallery.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files];
    if (files.length === 0) return;

    const validExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const validFiles = files.filter(f => {
      const ext = '.' + f.name.split('.').pop().toLowerCase();
      return validExtensions.includes(ext);
    });

    if (validFiles.length === 0) {
      Toast.error('No valid image files found');
      return;
    }

    await uploadFiles(validFiles);
  });
}

/**
 * Upload files and refresh gallery
 */
async function uploadFiles(files) {
  try {
    Loading.show();
    Toast.show(`Uploading ${files.length} images...`, 'info');

    await API.uploadCharacterImages(characterId, files);

    // Refresh data
    characterData = await API.getCharacter(characterId);
    renderImages();
    rebindImageEvents();

    Toast.success(`Uploaded ${files.length} images`);
  } catch (err) {
    console.error('Upload failed:', err);
    Toast.error(err.message || 'Upload failed');
  } finally {
    Loading.hide();
  }
}

/**
 * Rebind image gallery events after re-render
 * Note: This function is called after renderImages() to ensure fresh event bindings
 */
function rebindImageEvents() {
  // Events are bound in bindEvents() via event delegation on the gallery container
  // No need to rebind since we use event delegation
  // Re-initialize sortable after gallery re-render
  reinitSortable();
}

/**
 * Initialize Sortable.js for image gallery with Ctrl+drag behavior
 */
function initGallerySortable() {
  return new Sortable(imagesGallery, {
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.gallery__empty',
    onChoose: function(evt) {
      // Track if Ctrl was held when drag started
      this._ctrlHeld = evt.originalEvent && evt.originalEvent.ctrlKey;
      if (this._ctrlHeld) {
        console.log('[Sortable] Started reordering images with Ctrl+drag');
      }
    },
    onMove: function() {
      // Only allow movement if Ctrl was held at start
      if (!this._ctrlHeld) {
        return false;
      }
    },
    onEnd: async function(evt) {
      if (this._ctrlHeld && evt.oldIndex !== evt.newIndex) {
        await handleGalleryReorder();
      }
    }
  });
}

/**
 * Handle gallery reorder - save new order to server
 */
async function handleGalleryReorder() {
  const items = imagesGallery.querySelectorAll('.gallery__item');
  const filenames = Array.from(items).map(item => {
    const fullPath = item.dataset.path;
    return fullPath.split('/').pop();
  });

  console.log('[Sortable] New image order:', filenames);

  try {
    Loading.show();
    await API.reorderCharacterImages(characterId, filenames);
    Toast.success('Images reordered');
  } catch (err) {
    console.error('Failed to save order:', err);
    Toast.error('Failed to save order');
    // Refresh to restore original order
    characterData = await API.getCharacter(characterId);
    renderImages();
  } finally {
    Loading.hide();
  }
}

/**
 * Re-initialize sortable after gallery re-render
 */
function reinitSortable() {
  if (imagesSortable) {
    imagesSortable.destroy();
    imagesSortable = null;
  }
  imagesSortable = initGallerySortable();
}

/**
 * Bind event listeners
 */
function bindEvents() {
  // Setup drag and drop
  setupDragDrop();

  // Initialize sortable for Ctrl+drag reordering
  reinitSortable();

  // Description edit/save/cancel
  editDescriptionBtn.addEventListener('click', toggleEditMode);
  saveDescriptionBtn.addEventListener('click', saveDescription);
  cancelDescriptionBtn.addEventListener('click', exitEditMode);

  // Name editing
  itemName.addEventListener('click', startNameEdit);
  itemNameInput.addEventListener('blur', saveNameEdit);
  itemNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      saveNameEdit();
    } else if (e.key === 'Escape') {
      cancelNameEdit();
    }
  });

  // Image gallery clicks
  let clickTimer = null;
  let preventSingleClick = false;

  imagesGallery.addEventListener('click', (e) => {
    // Handle delete button click
    const deleteBtn = e.target.closest('.gallery__item-delete');
    if (deleteBtn) {
      e.stopPropagation();
      const item = deleteBtn.closest('.gallery__item');
      if (item) {
        deleteImage(item.dataset.path);
      }
      return;
    }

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
    // Ignore double-click on delete button
    if (e.target.closest('.gallery__item-delete')) return;

    const item = e.target.closest('.gallery__item');
    if (!item) return;

    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    preventSingleClick = true;

    setThumbnail(item.dataset.path);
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
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveDescription();
    }
  });
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
