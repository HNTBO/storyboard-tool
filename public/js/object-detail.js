/**
 * Object Detail Page Logic
 */

// State
let objectData = null;
let objectId = null;

// DOM Elements
const itemName = document.getElementById('item-name');
const itemNameInput = document.getElementById('item-name-input');
const imagesGallery = document.getElementById('images-gallery');
const thumbnailSection = document.getElementById('thumbnail-section');
const descriptionEditor = document.getElementById('description-editor');
const saveDescriptionBtn = document.getElementById('save-description-btn');
const descriptionIndicator = document.getElementById('description-indicator');
const folderPath = document.getElementById('folder-path');
const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightbox-image');

/**
 * Initialize the detail page
 */
async function init() {
  Toast.init();
  Loading.init();

  // Get object ID from URL
  const params = new URLSearchParams(window.location.search);
  objectId = params.get('id');

  if (!objectId) {
    Toast.error('No object specified');
    setTimeout(() => window.location.href = 'objects.html', 1500);
    return;
  }

  try {
    Loading.show();
    objectData = await API.getObject(objectId);
    renderHeader();
    renderImages();
    renderDescription();
    renderFolderInfo();
    bindEvents();
  } catch (err) {
    console.error('Failed to load object:', err);
    Toast.error('Failed to load object details');
    setTimeout(() => window.location.href = 'objects.html', 1500);
  } finally {
    Loading.hide();
  }
}

/**
 * Render header with name
 */
function renderHeader() {
  itemName.textContent = objectData.name;
  document.title = `${objectData.name} - Object Details`;
}

/**
 * Render images gallery
 */
function renderImages() {
  if (!objectData.images || objectData.images.length === 0) {
    imagesGallery.innerHTML = `
      <p class="gallery__empty">No images yet. Drag & drop images here.</p>
    `;
    thumbnailSection.style.display = 'none';
    return;
  }

  thumbnailSection.style.display = 'block';

  imagesGallery.innerHTML = objectData.images.map(imgPath => {
    const isSelected = objectData.thumbnailPath === imgPath;
    return `
      <div class="gallery__item ${isSelected ? 'selected' : ''}" data-path="${imgPath}">
        <img src="/${imgPath}" alt="Object image" loading="lazy">
      </div>
    `;
  }).join('');
}

/**
 * Render description editor
 */
function renderDescription() {
  descriptionEditor.value = objectData.description || '';
}

/**
 * Render folder info
 */
function renderFolderInfo() {
  folderPath.textContent = `objects/${objectData.folderName}`;
}

/**
 * Save description
 */
async function saveDescription() {
  descriptionIndicator.textContent = 'Saving...';
  descriptionIndicator.className = 'save-indicator save-indicator--saving';

  try {
    await API.saveObjectDescription(objectId, descriptionEditor.value);
    descriptionIndicator.textContent = 'Saved';
    descriptionIndicator.className = 'save-indicator save-indicator--saved';

    setTimeout(() => {
      descriptionIndicator.textContent = '';
    }, 2000);
  } catch (err) {
    console.error('Failed to save description:', err);
    Toast.error('Failed to save description');
    descriptionIndicator.textContent = 'Error';
    descriptionIndicator.className = 'save-indicator';
  }
}

/**
 * Set thumbnail for the object
 */
async function setThumbnail(imagePath) {
  try {
    await API.updateObject(objectId, { thumbnailPath: imagePath });
    objectData.thumbnailPath = imagePath;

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
  itemNameInput.value = objectData.name;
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

  if (newName === objectData.name) {
    itemNameInput.style.display = 'none';
    itemName.style.display = 'block';
    return;
  }

  itemName.textContent = newName;
  itemNameInput.style.display = 'none';
  itemName.style.display = 'block';

  try {
    const response = await API.updateObject(objectId, { name: newName });
    objectData.name = newName;
    if (response.folderName) {
      objectData.folderName = response.folderName;
      renderFolderInfo();
    }
    document.title = `${newName} - Object Details`;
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

    await API.uploadObjectImages(objectId, files);

    // Refresh data
    objectData = await API.getObject(objectId);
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
 * Bind event listeners
 */
function bindEvents() {
  // Setup drag and drop
  setupDragDrop();

  // Save button
  saveDescriptionBtn.addEventListener('click', saveDescription);

  // Auto-save on blur
  descriptionEditor.addEventListener('blur', saveDescription);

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
