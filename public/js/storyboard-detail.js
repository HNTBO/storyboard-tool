/**
 * Detail Page Logic for Castlevania Storyboard
 * Version-aware implementation with navigation and delete
 */

// State
let shotData = null;
let storyboardData = null;
let shotId = null;
let shareToken = null;
let currentVersion = null;
let deleteTarget = null; // {type: 'image'|'video'|'version', path?, version?}

const STATUS_CYCLE = ['draft', 'in-progress', 'approved'];
const PROMPT_PANEL_STORAGE_KEY = 'storyboardPromptPanelWidth';
const PROMPT_PANEL_DEFAULT_WIDTH = 820;
const PROMPT_PANEL_MIN_WIDTH = 340;
const PROMPT_PANEL_MAX_WIDTH = 820;
const PROMPT_PANEL_COMPACT_WIDTH = 860;

// DOM Elements
const shotTitle = document.getElementById('shot-title');
const shotPosition = document.getElementById('shot-position');
const shotStatus = document.getElementById('shot-status');
const imagesGallery = document.getElementById('images-gallery');
const videosGallery = document.getElementById('videos-gallery');
const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightbox-image');
const shotTitleInput = document.getElementById('shot-title-input');
const versionButtons = document.getElementById('version-buttons');
const createVersionBtn = document.getElementById('create-version-btn');
const prevShotBtn = document.getElementById('prev-shot-btn');
const nextShotBtn = document.getElementById('next-shot-btn');
const backLink = document.getElementById('back-link');

// Prompt buttons
const saveImagePromptBtn = document.getElementById('save-image-prompt-btn');
const previewImagePromptBtn = document.getElementById('preview-image-prompt-btn');
const saveVideoPromptBtn = document.getElementById('save-video-prompt-btn');
const previewVideoPromptBtn = document.getElementById('preview-video-prompt-btn');
const openPromptPanelBtn = document.getElementById('open-prompt-panel-btn');

// Prompt side panel
const promptPanel = document.getElementById('prompt-panel');
const promptPanelBackdrop = document.getElementById('prompt-panel-backdrop');
const promptPanelResizeHandle = document.getElementById('prompt-panel-resize-handle');
const closePromptPanelBtn = document.getElementById('close-prompt-panel');
const refreshPromptPanelBtn = document.getElementById('refresh-prompt-panel');
const promptPanelTitle = document.getElementById('prompt-panel-title');
const promptPanelVersion = document.getElementById('prompt-panel-version');
const promptPanelContent = document.getElementById('prompt-panel-content');
const promptPanelTabs = document.querySelectorAll('[data-prompt-tab]');

// Lightboxes
const videoLightbox = document.getElementById('video-lightbox');
const lightboxVideo = document.getElementById('lightbox-video');
const markdownLightbox = document.getElementById('markdown-lightbox');
const markdownLightboxTitle = document.getElementById('markdown-lightbox-title');
const markdownContent = document.getElementById('markdown-content');
const mediaInfoLightbox = document.getElementById('media-info-lightbox');
const mediaInfoTitle = document.getElementById('media-info-title');
const mediaInfoContent = document.getElementById('media-info-content');
const mediaInfoCopyPathBtn = document.getElementById('media-info-copy-path');
const mediaInfoRevealPathBtn = document.getElementById('media-info-reveal-path');
const closeMediaInfoLightboxBtn = document.getElementById('close-media-info-lightbox');

// Delete modal
const deleteModal = document.getElementById('delete-modal');
const deleteType = document.getElementById('delete-type');
const deleteMessage = document.getElementById('delete-message');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

// Settings elements
const detailSettingsBtn = document.getElementById('detail-settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const hideAiButtonsToggle = document.getElementById('hide-ai-buttons-toggle');
const hideCharactersToggle = document.getElementById('hide-characters-toggle');
const hideLocationsToggle = document.getElementById('hide-locations-toggle');
const hideObjectsToggle = document.getElementById('hide-objects-toggle');
const columnsSlider = document.getElementById('storyboard-columns-slider');
const columnsInput = document.getElementById('storyboard-columns-input');
const statusToggle = document.getElementById('storyboard-status-toggle');
const titleToggle = document.getElementById('storyboard-title-toggle');
const videoLabelToggle = document.getElementById('storyboard-video-label-toggle');

function getAssetPath(relativePath) {
  if (shareToken) return `/share/${shareToken}/${relativePath}`;
  return `/${relativePath}`;
}

async function loadShotDetailData() {
  if (shareToken) {
    shotData = await API.getSharedShot(shareToken, shotId);
    storyboardData = await API.getSharedStoryboard(shareToken);
    backLink.href = `/share/${shareToken}`;
    return;
  }

  // Ensure correct project is active before loading data.
  const savedProject = localStorage.getItem('activeStoryboardProject');
  if (savedProject) {
    const { active } = await API.getProjects();
    if (active !== savedProject) {
      await API.switchProject(savedProject);
    }
  }

  [shotData, storyboardData] = await Promise.all([
    API.getShot(shotId),
    API.getStoryboard()
  ]);
}

function syncCurrentVersion(preferredVersion = currentVersion) {
  if (!shotData.versions || shotData.versions.length === 0) {
    currentVersion = null;
    return;
  }

  const preferredExists = preferredVersion && shotData.versions.some(v => v.version === preferredVersion);
  currentVersion = preferredExists
    ? preferredVersion
    : shotData.versions[shotData.versions.length - 1].version;
}

function renderDetailPage() {
  applyVisibilitySettings();
  renderHeader();
  renderVersionSelector();
  renderCurrentVersion();
  setupNavigation();
}

async function init() {
  Toast.init();
  Loading.init();
  initializePromptPanelWidth();

  const params = new URLSearchParams(window.location.search);
  shotId = params.get('shot');
  shareToken = params.get('share');

  if (!shotId) {
    Toast.error('No shot specified');
    setTimeout(() => window.location.href = 'storyboard.html', 1500);
    return;
  }

  if (shareToken) {
    document.body.classList.add('read-only-mode');
    addReadOnlyBanner();
  }

  try {
    Loading.show('Loading shot...');

    await loadShotDetailData();
    syncCurrentVersion();
    renderDetailPage();
    bindEvents();

    if (!shareToken) {
      openPromptPanel(getDefaultPromptPanelType());
    }
  } catch (err) {
    console.error('Failed to load shot:', err);
    Toast.error('Failed to load shot details');
    const redirectUrl = shareToken ? `/share/${shareToken}` : 'storyboard.html';
    setTimeout(() => window.location.href = redirectUrl, 1500);
  } finally {
    Loading.hide();
  }
}

function addReadOnlyBanner() {
  const banner = document.createElement('div');
  banner.className = 'read-only-banner';
  banner.textContent = 'Viewing in read-only mode';
  document.body.insertBefore(banner, document.body.firstChild);
}

/**
 * Apply visibility settings from storyboard config
 */
function applyVisibilitySettings() {
  if (!storyboardData?.gridConfig) return;
  
  const config = storyboardData.gridConfig;
  document.body.classList.toggle('hide-ai-buttons', config.hideAiButtons || false);
  document.body.classList.toggle('hide-characters-nav', config.hideCharacters || false);
  document.body.classList.toggle('hide-locations-nav', config.hideLocations || false);
  document.body.classList.toggle('hide-objects-nav', config.hideObjects || false);
}

function renderHeader() {
  // Determine padding based on total slots
  const totalSlots = storyboardData?.gridConfig?.totalSlots || 99;
  const padLength = totalSlots > 99 ? 3 : 2;
  const paddedPosition = String(shotData.gridPosition).padStart(padLength, '0');
  
  shotPosition.textContent = paddedPosition;
  shotTitle.textContent = shotData.title;
  updateStatusDisplay();
}

function updateStatusDisplay() {
  const statusLabel = shotData.status.replace('-', ' ');
  shotStatus.textContent = statusLabel;
  shotStatus.className = `card__status card__status--${shotData.status}`;
}

function setupNavigation() {
  const cards = [...storyboardData.cards].sort((a, b) => a.gridPosition - b.gridPosition);
  const currentIndex = cards.findIndex(c => c.id === shotId);
  
  const prevCard = currentIndex > 0 ? cards[currentIndex - 1] : null;
  const nextCard = currentIndex < cards.length - 1 ? cards[currentIndex + 1] : null;

  prevShotBtn.disabled = !prevCard;
  nextShotBtn.disabled = !nextCard;
  
  prevShotBtn.dataset.shotId = prevCard?.id || '';
  nextShotBtn.dataset.shotId = nextCard?.id || '';
}

function navigateToShot(id) {
  if (!id) return;
  const url = shareToken 
    ? `storyboard-detail.html?shot=${encodeURIComponent(id)}&share=${shareToken}`
    : `storyboard-detail.html?shot=${encodeURIComponent(id)}`;
  window.location.href = url;
}

function renderVersionSelector() {
  if (!shotData.versions || shotData.versions.length === 0) {
    versionButtons.innerHTML = '<span class="version-bar__empty">No versions yet</span>';
    return;
  }

  const sortedVersions = [...shotData.versions].reverse();

  versionButtons.innerHTML = sortedVersions.map(v => {
    const versionNum = v.version.slice(1);
    const isActive = v.version === currentVersion;
    const hasContent = v.images.length > 0 || v.videos.length > 0 || v.hasImagePrompt || v.hasVideoPrompt;
    return `
      <button class="version-btn ${isActive ? 'version-btn--active' : ''} ${hasContent ? 'version-btn--has-content' : ''}" 
              data-version="${v.version}"
              title="Click to select • Ctrl+Click to delete">
        ${versionNum}
      </button>
    `;
  }).join('');
}

function renderCurrentVersion() {
  const versionData = getCurrentVersionData();
  
  if (!versionData) {
    imagesGallery.innerHTML = '<p class="gallery__empty">No images</p>';
    videosGallery.innerHTML = '<p class="gallery__empty">No videos</p>';
    updatePromptButtonStates(null);
    updatePromptPanelTabs();
    if (isPromptPanelOpen()) loadPromptPanelContent(promptPanelType);
    return;
  }

  renderImages(versionData);
  renderVideos(versionData);
  updatePromptButtonStates(versionData);
  updatePromptPanelTabs();
  if (isPromptPanelOpen()) loadPromptPanelContent(promptPanelType);
}

function getCurrentVersionData() {
  if (!shotData.versions || !currentVersion) return null;
  return shotData.versions.find(v => v.version === currentVersion);
}

function renderImages(versionData) {
  if (!versionData.images || versionData.images.length === 0) {
    imagesGallery.innerHTML = `<p class="gallery__empty">No images in ${currentVersion}</p>`;
    return;
  }

  imagesGallery.innerHTML = versionData.images.map(imgPath => {
    const isSelected = shotData.thumbnailPath === imgPath;
    return `
      <div class="gallery__item ${isSelected ? 'selected' : ''}"
           data-path="${imgPath}"
           data-type="image"
           title="Click to view • Ctrl+Click to set as thumbnail • Ctrl+drag to reorder">
        <img src="${getAssetPath(imgPath)}" alt="Shot image" loading="lazy">
        ${renderMediaActions(imgPath)}
        <button class="gallery__item-delete" data-path="${imgPath}" data-media="image" title="Delete image">&times;</button>
      </div>
    `;
  }).join('');
  refreshIcons();
}

function renderVideos(versionData) {
  resetActiveGalleryVideoScrub();

  if (!versionData.videos || versionData.videos.length === 0) {
    videosGallery.innerHTML = `<p class="gallery__empty">No videos in ${currentVersion}</p>`;
    return;
  }

  videosGallery.innerHTML = versionData.videos.map(vidPath => {
    const isSelected = shotData.thumbnailPath === vidPath;
    const posterPath = isSelected && shotData.thumbnailPosterPath ? getAssetPath(shotData.thumbnailPosterPath) : '';
    const posterAttr = posterPath ? ` poster="${escapeAttribute(posterPath)}"` : '';
    const thumbnailTime = isSelected && Number.isFinite(Number(shotData.thumbnailTime)) ? Number(shotData.thumbnailTime) : 0;
    return `
      <div class="gallery__item gallery__item--video ${isSelected ? 'selected' : ''}"
           data-path="${vidPath}"
           data-type="video"
           title="Click to play • Ctrl+Click to set as thumbnail • Ctrl+drag to reorder">
        <video src="${getAssetPath(vidPath)}" preload="metadata"${posterAttr} data-thumbnail-time="${thumbnailTime}"></video>
        <div class="gallery__item-overlay">▶</div>
        <span class="gallery__item-scrub-indicator" aria-hidden="true"></span>
        ${renderMediaActions(vidPath)}
        <button class="gallery__item-delete" data-path="${vidPath}" data-media="video" title="Delete video">🗑</button>
      </div>
    `;
  }).join('');
  syncSelectedVideoThumbnailFrames();
  setupVideoGalleryScrub();
  refreshIcons();
}

function resetActiveGalleryVideoScrub() {
  if (activeGalleryVideoReset) {
    activeGalleryVideoReset();
    activeGalleryVideoReset = null;
  }
}

function clampScrubRatio(value) {
  return Math.min(1, Math.max(0, value));
}

function seekGalleryVideo(video, time) {
  try {
    video.currentTime = time;
  } catch { }
}

function setupVideoGalleryScrub() {
  videosGallery.querySelectorAll('.gallery__item--video').forEach(setupVideoGalleryItemScrub);
}

function setupVideoGalleryItemScrub(item) {
  const video = item.querySelector('video');
  const indicator = item.querySelector('.gallery__item-scrub-indicator');
  if (!video) return;

  const restingTime = Number.isFinite(Number(video.dataset.thumbnailTime)) ? Number(video.dataset.thumbnailTime) : 0;
  let pendingTime = null;
  let seekFrame = null;
  let isScrubbing = false;

  const scheduleSeek = (time) => {
    pendingTime = time;
    if (seekFrame) return;

    seekFrame = requestAnimationFrame(() => {
      seekFrame = null;
      if (pendingTime === null) return;
      seekGalleryVideo(video, pendingTime);
      pendingTime = null;
    });
  };

  const handleDocumentMouseMove = (e) => {
    if (!item.contains(e.target)) {
      resetPreview();
    }
  };

  function setScrubbingActive(active) {
    if (!active) {
      if (!isScrubbing) return;

      isScrubbing = false;
      item.classList.remove('gallery__item--scrubbing');
      document.removeEventListener('mousemove', handleDocumentMouseMove);

      if (activeGalleryVideoReset === resetPreview) {
        activeGalleryVideoReset = null;
      }
      return;
    }

    if (activeGalleryVideoReset && activeGalleryVideoReset !== resetPreview) {
      activeGalleryVideoReset();
    }

    if (!isScrubbing) {
      isScrubbing = true;
      activeGalleryVideoReset = resetPreview;
      document.addEventListener('mousemove', handleDocumentMouseMove);
    }

    item.classList.add('gallery__item--scrubbing');
  }

  function resetPreview() {
    setScrubbingActive(false);
    item.classList.remove('gallery__item--scrubbing');

    if (indicator) {
      indicator.style.opacity = '0';
      indicator.style.transform = 'scaleX(0)';
    }

    video.pause();

    if (video.readyState > 0) {
      scheduleSeek(restingTime);
    }
  }

  video.addEventListener('loadedmetadata', () => {
    seekGalleryVideo(video, restingTime);
  }, { once: true });

  item.addEventListener('mousemove', (e) => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;

    const rect = item.getBoundingClientRect();
    const ratio = clampScrubRatio((e.clientX - rect.left) / rect.width);
    const targetTime = ratio * Math.max(video.duration - 0.04, 0);

    setScrubbingActive(true);
    if (indicator) {
      indicator.style.opacity = '1';
      indicator.style.transform = `scaleX(${ratio})`;
    }
    scheduleSeek(targetTime);
  });

  item.addEventListener('mouseleave', resetPreview);
  item.addEventListener('pointerleave', resetPreview);
}

function syncSelectedVideoThumbnailFrames() {
  videosGallery.querySelectorAll('.gallery__item.selected video[data-thumbnail-time]').forEach(video => {
    const thumbnailTime = Number(video.dataset.thumbnailTime);
    if (!Number.isFinite(thumbnailTime)) return;

    const seekToThumbnailTime = () => {
      try {
        video.currentTime = thumbnailTime;
      } catch { }
    };

    if (video.readyState > 0) {
      seekToThumbnailTime();
    } else {
      video.addEventListener('loadedmetadata', seekToThumbnailTime, { once: true });
    }
  });
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function renderMediaActions(mediaPath) {
  if (shareToken) return '';

  const safePath = escapeAttribute(mediaPath);
  const revealButton = window.electronAPI?.isElectron
    ? `<button class="gallery__item-action" data-action="reveal-media" data-path="${safePath}" title="Reveal in Explorer" aria-label="Reveal in Explorer"><i data-lucide="folder-search"></i></button>`
    : '';

  return `
    <div class="gallery__item-actions">
      <button class="gallery__item-action" data-action="show-media-info" data-path="${safePath}" title="Media info" aria-label="Media info"><i data-lucide="info"></i></button>
      <button class="gallery__item-action" data-action="copy-media-path" data-path="${safePath}" title="Copy file path" aria-label="Copy file path"><i data-lucide="copy"></i></button>
      ${revealButton}
    </div>
  `;
}

function updatePromptButtonStates(versionData) {
  if (!versionData) {
    previewImagePromptBtn.classList.remove('version-btn--has-content');
    previewVideoPromptBtn.classList.remove('version-btn--has-content');
    previewImagePromptBtn.disabled = true;
    previewVideoPromptBtn.disabled = true;
    return;
  }

  previewImagePromptBtn.disabled = !versionData.hasImagePrompt;
  previewVideoPromptBtn.disabled = !versionData.hasVideoPrompt;
  
  previewImagePromptBtn.classList.toggle('version-btn--has-content', versionData.hasImagePrompt);
  previewVideoPromptBtn.classList.toggle('version-btn--has-content', versionData.hasVideoPrompt);
}

// Delete functions
function openDeleteModal(type, message, target) {
  deleteType.textContent = type;
  deleteMessage.textContent = message;
  deleteTarget = target;
  deleteModal.classList.add('active');
}

function closeDeleteModal() {
  deleteModal.classList.remove('active');
  deleteTarget = null;
}

async function confirmDelete() {
  if (!deleteTarget) return;
  
  try {
    Loading.show();
    
    if (deleteTarget.type === 'version') {
      await API.deleteVersion(shotId, deleteTarget.version);
      shotData = await API.getShot(shotId);
      
      // Select another version if current was deleted
      if (currentVersion === deleteTarget.version) {
        currentVersion = shotData.versions.length > 0 
          ? shotData.versions[shotData.versions.length - 1].version 
          : null;
      }
      
      renderVersionSelector();
      renderCurrentVersion();
      Toast.success(`${deleteTarget.version} deleted`);
    } else if (deleteTarget.type === 'image' || deleteTarget.type === 'video') {
      await API.deleteMedia(shotId, currentVersion, deleteTarget.type, deleteTarget.path);
      shotData = await API.getShot(shotId);
      renderCurrentVersion();
      Toast.success(`${deleteTarget.type === 'image' ? 'Image' : 'Video'} deleted`);
    }
  } catch (err) {
    console.error('Delete failed:', err);
    Toast.error('Delete failed');
  } finally {
    Loading.hide();
    closeDeleteModal();
  }
}

async function setThumbnail(mediaPath) {
  try {
    const result = await API.setThumbnail(shotId, mediaPath);
    shotData.thumbnailPath = result.thumbnailPath ?? mediaPath;
    shotData.thumbnailPosterPath = result.thumbnailPosterPath || null;
    shotData.thumbnailTime = Number.isFinite(Number(result.thumbnailTime)) ? Number(result.thumbnailTime) : null;
    shotData.thumbnailAnalysis = result.thumbnailAnalysis || null;
    renderCurrentVersion();
    Toast.success('Thumbnail updated');
  } catch (err) {
    console.error('Failed to set thumbnail:', err);
    Toast.error('Failed to set thumbnail');
  }
}

async function cycleStatus() {
  const currentIndex = STATUS_CYCLE.indexOf(shotData.status);
  const nextIndex = (currentIndex + 1) % STATUS_CYCLE.length;
  shotData.status = STATUS_CYCLE[nextIndex];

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

function startTitleEdit() {
  shotTitle.style.display = 'none';
  shotTitleInput.style.display = 'block';
  shotTitleInput.value = shotData.title;
  shotTitleInput.focus();
  shotTitleInput.select();
}

async function saveTitleEdit() {
  const newTitle = shotTitleInput.value.trim();

  if (!newTitle || newTitle === shotData.title) {
    shotTitleInput.style.display = 'none';
    shotTitle.style.display = 'block';
    return;
  }

  shotTitle.textContent = newTitle;
  shotTitleInput.style.display = 'none';
  shotTitle.style.display = 'block';

  try {
    const response = await API.updateTitle(shotId, newTitle);
    shotData.title = newTitle;
    if (response.folderName) {
      shotData.folderName = response.folderName;
    }

    const card = storyboardData.cards.find(c => c.id === shotId);
    if (card) {
      card.title = newTitle;
      card.updatedAt = new Date().toISOString();
      if (response.folderName) card.folderName = response.folderName;
    }

    Toast.success('Title updated');
  } catch (err) {
    console.error('Failed to save title:', err);
    Toast.error('Failed to save title');
  }
}

function cancelTitleEdit() {
  shotTitleInput.style.display = 'none';
  shotTitle.style.display = 'block';
}

// Lightbox functions
// Unified media navigation state: holds the ordered list of images+videos
// for the current version and the active index.
let mediaLightboxState = { items: [], index: -1 };

function buildMediaList() {
  const versionData = getCurrentVersionData();
  if (!versionData) return [];
  const images = (versionData.images || []).map(p => ({ path: p, type: 'image' }));
  const videos = (versionData.videos || []).map(p => ({ path: p, type: 'video' }));
  return [...images, ...videos];
}

function isMediaLightboxOpen() {
  return lightbox.classList.contains('active') || videoLightbox.classList.contains('active');
}

function showImageItem(path) {
  // Hide video modal if it was showing
  if (videoLightbox.classList.contains('active')) {
    videoLightbox.classList.remove('active');
    lightboxVideo.pause();
    lightboxVideo.src = '';
  }
  lightboxImage.src = getAssetPath(path);
  lightbox.classList.add('active');
}

function showVideoItem(path) {
  // Hide image modal if it was showing
  if (lightbox.classList.contains('active')) {
    lightbox.classList.remove('active');
    lightboxImage.src = '';
  }
  lightboxVideo.src = getAssetPath(path);
  videoLightbox.classList.add('active');
}

function openMediaLightbox(path) {
  const items = buildMediaList();
  const index = items.findIndex(it => it.path === path);
  if (index === -1) return;
  mediaLightboxState = { items, index };
  const item = items[index];
  if (item.type === 'image') showImageItem(item.path);
  else showVideoItem(item.path);
}

function navigateMediaLightbox(delta) {
  const { items, index } = mediaLightboxState;
  if (!items.length || index === -1) return;
  const nextIndex = (index + delta + items.length) % items.length;
  mediaLightboxState.index = nextIndex;
  const item = items[nextIndex];
  if (item.type === 'image') showImageItem(item.path);
  else showVideoItem(item.path);
}

function closeLightbox() {
  lightbox.classList.remove('active');
  lightboxImage.src = '';
  mediaLightboxState = { items: [], index: -1 };
}

function closeVideoLightbox() {
  videoLightbox.classList.remove('active');
  lightboxVideo.pause();
  lightboxVideo.src = '';
  mediaLightboxState = { items: [], index: -1 };
}

// Store current prompt data for block deletion
let currentPromptData = { type: null, blocks: [] };
let currentMediaInfoPath = null;
let promptPanelType = 'image';
let promptPanelRequestId = 0;
let isPromptPanelResizing = false;
let isRefreshingShot = false;
let activeGalleryVideoReset = null;

function getPromptTypeLabel(type) {
  return type === 'video' ? 'Video' : 'Image';
}

function isPromptPanelOpen() {
  return promptPanel?.classList.contains('active') || false;
}

function getViewportLayoutWidth() {
  return document.documentElement?.clientWidth || window.innerWidth;
}

function isCompactPromptPanelLayout() {
  return getViewportLayoutWidth() <= PROMPT_PANEL_COMPACT_WIDTH;
}

function getPromptPanelMaxWidth() {
  const layoutWidth = getViewportLayoutWidth();
  if (isCompactPromptPanelLayout()) return layoutWidth;
  return Math.max(PROMPT_PANEL_MIN_WIDTH, Math.min(PROMPT_PANEL_MAX_WIDTH, Math.floor(layoutWidth * 0.64)));
}

function clampPromptPanelWidth(width) {
  const numericWidth = Number(width);
  const targetWidth = Number.isFinite(numericWidth) ? numericWidth : PROMPT_PANEL_DEFAULT_WIDTH;
  return Math.min(Math.max(targetWidth, PROMPT_PANEL_MIN_WIDTH), getPromptPanelMaxWidth());
}

function setPromptPanelWidth(width, persist = true) {
  const nextWidth = clampPromptPanelWidth(width);
  document.body.style.setProperty('--prompt-panel-width', `${nextWidth}px`);

  if (persist && !isCompactPromptPanelLayout()) {
    localStorage.setItem(PROMPT_PANEL_STORAGE_KEY, String(nextWidth));
  }

  return nextWidth;
}

function getStoredPromptPanelWidth() {
  const storedWidth = Number(localStorage.getItem(PROMPT_PANEL_STORAGE_KEY));
  return Number.isFinite(storedWidth) && storedWidth > 0 ? storedWidth : getPromptPanelMaxWidth();
}

function syncPromptPanelBackdrop() {
  if (!promptPanelBackdrop) return;

  const shouldShowBackdrop = isPromptPanelOpen() && isCompactPromptPanelLayout();
  promptPanelBackdrop.hidden = !shouldShowBackdrop;
  promptPanelBackdrop.classList.toggle('active', shouldShowBackdrop);
}

function initializePromptPanelWidth() {
  setPromptPanelWidth(getStoredPromptPanelWidth(), false);

  window.addEventListener('resize', () => {
    setPromptPanelWidth(getStoredPromptPanelWidth(), false);
    syncPromptPanelBackdrop();
  });
}

function beginPromptPanelResize(e) {
  if (!promptPanel || isCompactPromptPanelLayout()) return;

  e.preventDefault();
  isPromptPanelResizing = true;
  document.body.classList.add('prompt-panel-resizing');
  promptPanelResizeHandle?.setPointerCapture?.(e.pointerId);

  window.addEventListener('pointermove', resizePromptPanel);
  window.addEventListener('pointerup', endPromptPanelResize, { once: true });
  resizePromptPanel(e);
}

function resizePromptPanel(e) {
  if (!isPromptPanelResizing) return;
  setPromptPanelWidth(getViewportLayoutWidth() - e.clientX);
}

function endPromptPanelResize() {
  if (!isPromptPanelResizing) return;

  isPromptPanelResizing = false;
  document.body.classList.remove('prompt-panel-resizing');
  window.removeEventListener('pointermove', resizePromptPanel);
}

function handlePromptPanelResizeKey(e) {
  if (!promptPanelResizeHandle || isCompactPromptPanelLayout()) return;

  const currentWidth = parseInt(getComputedStyle(document.body).getPropertyValue('--prompt-panel-width'), 10) || getStoredPromptPanelWidth();
  let nextWidth = currentWidth;

  if (e.key === 'ArrowLeft') nextWidth = currentWidth + 24;
  else if (e.key === 'ArrowRight') nextWidth = currentWidth - 24;
  else if (e.key === 'Home') nextWidth = PROMPT_PANEL_MIN_WIDTH;
  else if (e.key === 'End') nextWidth = getPromptPanelMaxWidth();
  else return;

  e.preventDefault();
  setPromptPanelWidth(nextWidth);
}

function togglePromptPanel() {
  if (shareToken) return;

  if (isPromptPanelOpen()) {
    closePromptPanel();
  } else {
    openPromptPanel(promptPanelType || 'image');
  }
}

function getDefaultPromptPanelType() {
  const versionData = getCurrentVersionData();
  if (versionData?.hasImagePrompt) return 'image';
  if (versionData?.hasVideoPrompt) return 'video';
  return promptPanelType || 'image';
}

function versionHasPrompt(versionData, type) {
  if (!versionData) return false;
  return type === 'video' ? versionData.hasVideoPrompt : versionData.hasImagePrompt;
}

function updatePromptPanelTabs() {
  const versionData = getCurrentVersionData();

  promptPanelTabs.forEach(tab => {
    const type = tab.dataset.promptTab === 'video' ? 'video' : 'image';
    const isActive = type === promptPanelType;
    tab.classList.toggle('prompt-panel__tab--active', isActive);
    tab.classList.toggle('prompt-panel__tab--has-content', versionHasPrompt(versionData, type));
    tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  if (promptPanelVersion) {
    promptPanelVersion.textContent = currentVersion || 'No version';
  }
}

async function loadPromptPanelContent(type = promptPanelType) {
  if (!promptPanelContent) return;

  promptPanelType = type === 'video' ? 'video' : 'image';
  const requestId = ++promptPanelRequestId;
  const versionData = getCurrentVersionData();

  if (promptPanelTitle) {
    promptPanelTitle.textContent = `${getPromptTypeLabel(promptPanelType)} Prompt`;
  }

  updatePromptPanelTabs();

  if (!currentVersion) {
    currentPromptData = { type: promptPanelType, blocks: [] };
    promptPanelContent.innerHTML = '<p class="prompt-empty">Select or create a version to view prompts.</p>';
    return;
  }

  if (!versionHasPrompt(versionData, promptPanelType)) {
    currentPromptData = { type: promptPanelType, blocks: [] };
    promptPanelContent.innerHTML = renderPromptBlocks([]);
    return;
  }

  promptPanelContent.innerHTML = '<p class="prompt-empty">Loading prompt...</p>';

  try {
    const result = await API.getVersionPrompt(shotId, currentVersion, promptPanelType);
    if (requestId !== promptPanelRequestId) return;

    const blocks = result?.blocks || [];
    currentPromptData = { type: promptPanelType, blocks };
    promptPanelContent.innerHTML = renderPromptBlocks(blocks);
    refreshIcons();
  } catch (err) {
    if (requestId !== promptPanelRequestId) return;

    console.error('Failed to load prompt panel:', err);
    currentPromptData = { type: promptPanelType, blocks: [] };
    promptPanelContent.innerHTML = '<p class="prompt-empty">Failed to load this prompt.</p>';
    Toast.error('Failed to load prompt');
  }
}

function openPromptPanel(type = 'image') {
  if (!promptPanel || shareToken) return;

  promptPanelType = type === 'video' ? 'video' : 'image';
  setPromptPanelWidth(getStoredPromptPanelWidth(), false);
  document.body.classList.add('prompt-panel-open');
  promptPanel.classList.add('active');
  promptPanel.setAttribute('aria-hidden', 'false');
  syncPromptPanelBackdrop();

  loadPromptPanelContent(promptPanelType);
}

function closePromptPanel() {
  if (!promptPanel) return;

  document.body.classList.remove('prompt-panel-open');
  promptPanel.classList.remove('active');
  promptPanel.setAttribute('aria-hidden', 'true');
  currentPromptData = { type: null, blocks: [] };
  syncPromptPanelBackdrop();
}

function setPromptRefreshState(isRefreshing) {
  if (!refreshPromptPanelBtn) return;

  refreshPromptPanelBtn.classList.toggle('is-refreshing', isRefreshing);
  refreshPromptPanelBtn.disabled = isRefreshing;
  refreshPromptPanelBtn.setAttribute('aria-busy', isRefreshing ? 'true' : 'false');
}

async function refreshCurrentShot() {
  if (isRefreshingShot || !shotId) return;

  isRefreshingShot = true;
  const preferredVersion = currentVersion;
  setPromptRefreshState(true);

  try {
    Loading.show('Refreshing shot...');
    await loadShotDetailData();
    syncCurrentVersion(preferredVersion);
    renderDetailPage();
    Toast.success('Shot refreshed');
  } catch (err) {
    console.error('Failed to refresh shot:', err);
    Toast.error(err.message || 'Failed to refresh shot');
  } finally {
    isRefreshingShot = false;
    setPromptRefreshState(false);
    Loading.hide();
  }
}

function isRefreshShortcut(e) {
  const key = e.key.toLowerCase();
  const isSoftReload = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === 'r';
  const isF5Reload = !e.ctrlKey && !e.metaKey && !e.altKey && key === 'f5';
  return isSoftReload || isF5Reload;
}

function openMarkdownLightbox(blocks, title, type) {
  markdownLightboxTitle.textContent = title;
  currentPromptData = { type, blocks };
  markdownContent.innerHTML = renderPromptBlocks(blocks);
  refreshIcons();
  markdownLightbox.classList.add('active');
}

function closeMarkdownLightbox() {
  markdownLightbox.classList.remove('active');
  currentPromptData = { type: null, blocks: [] };
}

function renderPromptBlocks(blocks) {
  if (!blocks || blocks.length === 0) {
    return '<p class="prompt-empty">No prompts saved yet.</p>';
  }

  const totalPrompts = blocks.length;

  return blocks.map((block, index) => {
    const date = new Date(block.timestamp);
    const formattedDate = date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const promptNumber = totalPrompts - index;

    return `
      <div class="prompt-block" data-block-id="${block.id}">
        <div class="prompt-block__header">
          <div class="prompt-block__meta">
            <span class="prompt-block__number" aria-label="Prompt ${promptNumber}">${promptNumber}</span>
            <span class="prompt-block__timestamp">${formattedDate}</span>
          </div>
          <div class="prompt-block__actions">
            <button class="prompt-block__action prompt-block__copy" data-block-id="${block.id}" title="Copy prompt ${promptNumber}" aria-label="Copy prompt ${promptNumber}">
              <i data-lucide="copy"></i>
            </button>
            <button class="prompt-block__action prompt-block__delete" data-block-id="${block.id}" title="Delete prompt ${promptNumber}" aria-label="Delete prompt ${promptNumber}">&times;</button>
          </div>
        </div>
        <div class="prompt-block__content">${escapeHtml(block.content)}</div>
      </div>
    `;
  }).join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeAttribute(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }

  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function renderMediaInfoRows(rows) {
  return rows
    .filter(row => row.value !== null && row.value !== undefined && row.value !== '')
    .map(row => `
      <div class="media-info-row">
        <div class="media-info-row__label">${escapeHtml(row.label)}</div>
        <div class="media-info-row__value">${escapeHtml(String(row.value))}</div>
      </div>
    `)
    .join('');
}

async function resolveMediaFilesystemPath(mediaPath) {
  const result = await API.resolveMediaPath(mediaPath);
  return result.absolutePath;
}

async function copyMediaPath(mediaPath) {
  try {
    const absolutePath = await resolveMediaFilesystemPath(mediaPath);
    await navigator.clipboard.writeText(absolutePath);
    Toast.success('File path copied');
  } catch (err) {
    console.error('Failed to copy media path:', err);
    Toast.error(err.message || 'Failed to copy file path');
  }
}

async function revealMediaPath(mediaPath) {
  if (!window.electronAPI?.revealPath) {
    Toast.error('Reveal is only available in the desktop app');
    return;
  }

  try {
    const absolutePath = await resolveMediaFilesystemPath(mediaPath);
    const result = await window.electronAPI.revealPath(absolutePath);

    if (!result?.success) {
      throw new Error(result?.error || 'Failed to reveal file');
    }
  } catch (err) {
    console.error('Failed to reveal media path:', err);
    Toast.error(err.message || 'Failed to reveal file');
  }
}

async function showMediaInfo(mediaPath) {
  try {
    Loading.show();
    const metadata = await API.getMediaMetadata(mediaPath);
    currentMediaInfoPath = mediaPath;

    const asset = metadata.asset || {};
    mediaInfoTitle.textContent = metadata.filename || 'Media Info';
    mediaInfoContent.innerHTML = renderMediaInfoRows([
      { label: 'Source', value: metadata.source === 'asset_pool' ? 'Asset pool' : 'Legacy version folder' },
      { label: 'Asset ID', value: asset.id || '' },
      { label: 'Stable filename', value: metadata.filename },
      { label: 'Original filename', value: asset.originalFilename || '' },
      { label: 'Shot at import', value: asset.shotTitleAtImport || '' },
      { label: 'Version at import', value: asset.versionAtImport || '' },
      { label: 'Iteration', value: asset.iteration ? `i${String(asset.iteration).padStart(2, '0')}` : '' },
      { label: 'Size', value: formatBytes(metadata.size) },
      { label: 'Modified', value: metadata.modifiedAt ? new Date(metadata.modifiedAt).toLocaleString() : '' },
      { label: 'Relative path', value: metadata.path },
      { label: 'Absolute path', value: metadata.absolutePath }
    ]);

    mediaInfoRevealPathBtn.style.display = window.electronAPI?.revealPath ? '' : 'none';
    mediaInfoLightbox.classList.add('active');
  } catch (err) {
    console.error('Failed to load media info:', err);
    Toast.error(err.message || 'Failed to load media info');
  } finally {
    Loading.hide();
  }
}

function closeMediaInfoLightbox() {
  mediaInfoLightbox.classList.remove('active');
  mediaInfoContent.innerHTML = '';
  currentMediaInfoPath = null;
}

async function handleMediaActionClick(e) {
  const actionBtn = e.target.closest('.gallery__item-action');
  if (!actionBtn) return false;

  e.preventDefault();
  e.stopPropagation();

  const mediaPath = actionBtn.dataset.path;
  if (actionBtn.dataset.action === 'show-media-info') {
    await showMediaInfo(mediaPath);
  } else if (actionBtn.dataset.action === 'copy-media-path') {
    await copyMediaPath(mediaPath);
  } else if (actionBtn.dataset.action === 'reveal-media') {
    await revealMediaPath(mediaPath);
  }

  return true;
}

async function deletePromptBlock(blockId) {
  if (!currentPromptData.type || !currentVersion) return;
  const promptType = currentPromptData.type;

  try {
    Loading.show();
    await API.deletePromptBlock(shotId, currentVersion, promptType, blockId);

    // Refresh shot data and re-render
    shotData = await API.getShot(shotId);
    renderVersionSelector();
    renderCurrentVersion();

    // Refresh the legacy modal if it is still being used somewhere.
    if (markdownLightbox.classList.contains('active')) {
      const result = await API.getVersionPrompt(shotId, currentVersion, promptType);
      if (result && result.blocks && result.blocks.length > 0) {
        currentPromptData = { type: promptType, blocks: result.blocks };
        markdownContent.innerHTML = renderPromptBlocks(result.blocks);
        refreshIcons();
      } else {
        closeMarkdownLightbox();
      }
    }

    Toast.success('Prompt deleted');
  } catch (err) {
    console.error('Failed to delete prompt block:', err);
    Toast.error(err.message || 'Failed to delete prompt');
  } finally {
    Loading.hide();
  }
}

async function copyPromptBlock(blockId) {
  const block = currentPromptData.blocks.find(item => item.id === blockId);
  if (!block) {
    Toast.error('Prompt not found');
    return;
  }

  try {
    await navigator.clipboard.writeText(block.content);
    Toast.success('Prompt copied');
  } catch (err) {
    console.error('Failed to copy prompt:', err);
    Toast.error('Could not copy prompt');
  }
}

async function handlePromptBlockActionClick(e) {
  const copyBtn = e.target.closest('.prompt-block__copy');
  if (copyBtn) {
    e.stopPropagation();
    const blockId = copyBtn.dataset.blockId;
    if (blockId) {
      await copyPromptBlock(blockId);
    }
    return;
  }

  const deleteBtn = e.target.closest('.prompt-block__delete');
  if (deleteBtn) {
    e.stopPropagation();
    const blockId = deleteBtn.dataset.blockId;
    if (blockId) {
      const confirmed = await Confirm.show('Are you sure you want to delete this prompt entry?', 'Prompt Entry');
      if (confirmed) {
        deletePromptBlock(blockId);
      }
    }
  }
}

function selectVersion(version) {
  currentVersion = version;
  renderVersionSelector();
  renderCurrentVersion();
}

async function createNewVersion() {
  try {
    Loading.show();
    const result = await API.createVersion(shotId);
    shotData = await API.getShot(shotId);
    currentVersion = result.version;
    renderVersionSelector();
    renderCurrentVersion();
    Toast.success(`Created ${result.version}`);
  } catch (err) {
    console.error('Failed to create version:', err);
    Toast.error('Failed to create version');
  } finally {
    Loading.hide();
  }
}

async function savePromptFromClipboard(type) {
  if (!currentVersion) {
    Toast.error('Please select or create a version first');
    return;
  }

  try {
    const clipboardText = await navigator.clipboard.readText();
    if (!clipboardText || !clipboardText.trim()) {
      Toast.error('Clipboard is empty');
      return;
    }

    Loading.show();
    await API.saveVersionPrompt(shotId, currentVersion, type, clipboardText);
    shotData = await API.getShot(shotId);
    renderVersionSelector();
    renderCurrentVersion();
    Toast.success(`${type === 'image' ? 'Image' : 'Video'} prompt saved`);
  } catch (err) {
    console.error('Failed to save prompt:', err);
    if (err.name === 'NotAllowedError') {
      Toast.error('Clipboard access denied');
    } else {
      Toast.error('Failed to save prompt');
    }
  } finally {
    Loading.hide();
  }
}

async function previewPrompt(type) {
  openPromptPanel(type);
}

function setupDragDrop(gallery, mediaType) {
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    gallery.addEventListener(eventName, () => gallery.classList.add('gallery--dragover'));
  });

  ['dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, () => gallery.classList.remove('gallery--dragover'));
  });

  gallery.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files];
    if (files.length === 0 || !currentVersion) return;

    const validExtensions = mediaType === 'images'
      ? ['.png', '.jpg', '.jpeg', '.webp', '.gif']
      : ['.mp4', '.webm', '.mov'];

    const validFiles = files.filter(f => {
      const ext = '.' + f.name.split('.').pop().toLowerCase();
      return validExtensions.includes(ext);
    });

    if (validFiles.length === 0) {
      Toast.error(`No valid ${mediaType} files found`);
      return;
    }

    await uploadVersionFiles(validFiles, mediaType);
  });
}

async function uploadVersionFiles(files, mediaType) {
  if (!currentVersion) {
    Toast.error('Please select or create a version first');
    return;
  }

  try {
    Loading.show();
    Toast.show(`Uploading ${files.length} ${mediaType}...`, 'info');
    await API.uploadVersionFiles(shotId, currentVersion, mediaType, files);
    shotData = await API.getShot(shotId);
    renderCurrentVersion();
    Toast.success(`Uploaded ${files.length} ${mediaType}`);
  } catch (err) {
    console.error('Upload failed:', err);
    Toast.error(err.message || 'Upload failed');
  } finally {
    Loading.hide();
  }
}

// Sortable instances
let imagesSortable = null;
let videosSortable = null;

/**
 * Initialize Sortable.js for image/video galleries with Ctrl+drag behavior
 */
function initGallerySortable(gallery, mediaType) {
  return new Sortable(gallery, {
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.gallery__empty', // Don't drag empty message
    onChoose: function(evt) {
      // Check if Ctrl is held when starting to drag
      this._ctrlHeld = evt.originalEvent && evt.originalEvent.ctrlKey;
      if (this._ctrlHeld) {
        console.log(`[Sortable] Started reordering ${mediaType} with Ctrl+drag`);
      }
    },
    onMove: function() {
      // Block movement if Ctrl wasn't held at start
      if (!this._ctrlHeld) {
        return false;
      }
    },
    onEnd: async function(evt) {
      // Only save if Ctrl was held (actual reorder intended)
      if (this._ctrlHeld && evt.oldIndex !== evt.newIndex) {
        await handleGalleryReorder(gallery, mediaType);
      }
    }
  });
}

/**
 * Handle reordering of gallery items
 */
async function handleGalleryReorder(gallery, mediaType) {
  if (!currentVersion) return;

  // Get new order from DOM
  const items = gallery.querySelectorAll('.gallery__item');
  const filenames = Array.from(items).map(item => {
    const fullPath = item.dataset.path;
    // Extract just the filename from path like "shots/folder/v01/images/file.png"
    return fullPath.split('/').pop();
  });

  console.log(`[Sortable] New ${mediaType} order:`, filenames);

  try {
    Loading.show();
    await API.reorderVersionMedia(shotId, currentVersion, mediaType, filenames);
    Toast.success(`${mediaType === 'images' ? 'Images' : 'Videos'} reordered`);
  } catch (err) {
    console.error('Failed to save order:', err);
    Toast.error('Failed to save order');
    // Re-render to restore original order
    shotData = await API.getShot(shotId);
    renderCurrentVersion();
  } finally {
    Loading.hide();
  }
}

/**
 * Re-initialize Sortable after gallery re-render
 */
function reinitSortables() {
  if (imagesSortable) {
    imagesSortable.destroy();
    imagesSortable = null;
  }
  if (videosSortable) {
    videosSortable.destroy();
    videosSortable = null;
  }

  // Only init if not in read-only mode
  if (!shareToken) {
    imagesSortable = initGallerySortable(imagesGallery, 'images');
    videosSortable = initGallerySortable(videosGallery, 'videos');
  }
}

function bindEvents() {
  if (shareToken) {
    bindReadOnlyEvents();
    return;
  }

  setupDragDrop(imagesGallery, 'images');
  setupDragDrop(videosGallery, 'videos');

  // Initialize Sortable for reordering with Ctrl+drag
  reinitSortables();

  shotStatus.addEventListener('click', cycleStatus);

  shotTitle.addEventListener('click', startTitleEdit);
  shotTitleInput.addEventListener('blur', saveTitleEdit);
  shotTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveTitleEdit();
    else if (e.key === 'Escape') cancelTitleEdit();
  });

  // Navigation
  prevShotBtn.addEventListener('click', () => navigateToShot(prevShotBtn.dataset.shotId));
  nextShotBtn.addEventListener('click', () => navigateToShot(nextShotBtn.dataset.shotId));

  // Version selection and deletion (Ctrl+Click to delete)
  versionButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('.version-btn');
    if (!btn || !btn.dataset.version) return;
    
    if (e.ctrlKey) {
      // Ctrl+Click to delete
      const version = btn.dataset.version;
      openDeleteModal('Version', `Are you sure you want to delete ${version}? This will remove all images, videos, and prompts in this version.`, {
        type: 'version',
        version
      });
    } else {
      // Normal click to select
      selectVersion(btn.dataset.version);
    }
  });

  createVersionBtn.addEventListener('click', createNewVersion);

  // Prompt buttons
  openPromptPanelBtn?.addEventListener('click', () => openPromptPanel());
  saveImagePromptBtn.addEventListener('click', () => savePromptFromClipboard('image'));
  saveVideoPromptBtn.addEventListener('click', () => savePromptFromClipboard('video'));
  previewImagePromptBtn.addEventListener('click', () => previewPrompt('image'));
  previewVideoPromptBtn.addEventListener('click', () => previewPrompt('video'));

  closePromptPanelBtn?.addEventListener('click', closePromptPanel);
  refreshPromptPanelBtn?.addEventListener('click', refreshCurrentShot);
  promptPanelBackdrop?.addEventListener('click', closePromptPanel);
  promptPanelTabs.forEach(tab => {
    tab.addEventListener('click', () => loadPromptPanelContent(tab.dataset.promptTab));
  });
  promptPanelResizeHandle?.addEventListener('pointerdown', beginPromptPanelResize);
  promptPanelResizeHandle?.addEventListener('keydown', handlePromptPanelResizeKey);

  // Image gallery (Ctrl+Click to set thumbnail)
  imagesGallery.addEventListener('click', async (e) => {
    if (await handleMediaActionClick(e)) return;

    // Check for delete button
    const deleteBtn = e.target.closest('.gallery__item-delete');
    if (deleteBtn) {
      e.stopPropagation();
      openDeleteModal('Image', 'Are you sure you want to delete this image?', {
        type: 'image',
        path: deleteBtn.dataset.path
      });
      return;
    }
    
    const item = e.target.closest('.gallery__item');
    if (!item) return;
    
    if (e.ctrlKey) {
      // Ctrl+Click to set as thumbnail
      e.preventDefault();
      setThumbnail(item.dataset.path);
    } else {
      // Normal click opens lightbox
      openMediaLightbox(item.dataset.path);
    }
  });

  // Video gallery
  videosGallery.addEventListener('click', async (e) => {
    if (await handleMediaActionClick(e)) return;

    // Check for delete button
    const deleteBtn = e.target.closest('.gallery__item-delete');
    if (deleteBtn) {
      e.stopPropagation();
      openDeleteModal('Video', 'Are you sure you want to delete this video?', {
        type: 'video',
        path: deleteBtn.dataset.path
      });
      return;
    }

    const item = e.target.closest('.gallery__item');
    if (!item) return;

    if (e.ctrlKey) {
      // Ctrl+Click to set as thumbnail
      e.preventDefault();
      setThumbnail(item.dataset.path);
    } else {
      openMediaLightbox(item.dataset.path);
    }
  });

  // Delete modal
  cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  confirmDeleteBtn.addEventListener('click', confirmDelete);
  deleteModal.querySelector('.modal__backdrop')?.addEventListener('click', closeDeleteModal);

  // Lightboxes
  lightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeLightbox);
  videoLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeVideoLightbox);
  markdownLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeMarkdownLightbox);
  mediaInfoLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeMediaInfoLightbox);
  document.getElementById('close-markdown-lightbox')?.addEventListener('click', closeMarkdownLightbox);
  closeMediaInfoLightboxBtn?.addEventListener('click', closeMediaInfoLightbox);
  mediaInfoCopyPathBtn?.addEventListener('click', () => {
    if (currentMediaInfoPath) copyMediaPath(currentMediaInfoPath);
  });
  mediaInfoRevealPathBtn?.addEventListener('click', () => {
    if (currentMediaInfoPath) revealMediaPath(currentMediaInfoPath);
  });

  // Lightbox navigation buttons (prev/next across images + videos)
  document.querySelectorAll('[data-lightbox-nav]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateMediaLightbox(btn.dataset.lightboxNav === 'next' ? 1 : -1);
    });
  });

  // Prompt block actions (event delegation)
  markdownContent.addEventListener('click', handlePromptBlockActionClick);
  promptPanelContent?.addEventListener('click', handlePromptBlockActionClick);

  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      togglePromptPanel();
      return;
    }

    if (isRefreshShortcut(e)) {
      e.preventDefault();
      refreshCurrentShot();
      return;
    }

    if (e.key === 'Escape') {
      closeLightbox();
      closeVideoLightbox();
      closeMarkdownLightbox();
      closePromptPanel();
      closeMediaInfoLightbox();
      closeDeleteModal();
    }
    if (e.target.matches('input, textarea')) return;
    if (isPromptPanelOpen()) return;
    // Arrow navigation: within lightbox if open, otherwise between shots
    if (e.key === 'ArrowLeft') {
      if (isMediaLightboxOpen()) navigateMediaLightbox(-1);
      else navigateToShot(prevShotBtn.dataset.shotId);
    }
    if (e.key === 'ArrowRight') {
      if (isMediaLightboxOpen()) navigateMediaLightbox(1);
      else navigateToShot(nextShotBtn.dataset.shotId);
    }
  });

  // Double-click background to return to grid
  document.querySelector('.detail-main').addEventListener('dblclick', (e) => {
    // Only trigger on background clicks (not on interactive elements)
    const interactive = e.target.closest('button, a, input, textarea, .gallery__item, .version-btn, .card__status');
    if (!interactive) {
      const url = shareToken ? `/share/${shareToken}` : 'storyboard.html';
      window.location.href = url;
    }
  });
}

function bindReadOnlyEvents() {
  createVersionBtn.style.display = 'none';
  if (openPromptPanelBtn) openPromptPanelBtn.style.display = 'none';
  document.getElementById('images-section').querySelector('.media-section__buttons').style.display = 'none';
  document.getElementById('videos-section').querySelector('.media-section__buttons').style.display = 'none';

  prevShotBtn.addEventListener('click', () => navigateToShot(prevShotBtn.dataset.shotId));
  nextShotBtn.addEventListener('click', () => navigateToShot(nextShotBtn.dataset.shotId));

  versionButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('.version-btn');
    if (btn && btn.dataset.version) selectVersion(btn.dataset.version);
  });

  imagesGallery.addEventListener('click', async (e) => {
    if (await handleMediaActionClick(e)) return;

    const item = e.target.closest('.gallery__item');
    if (!item) return;
    openMediaLightbox(item.dataset.path);
  });

  videosGallery.addEventListener('click', async (e) => {
    if (await handleMediaActionClick(e)) return;

    const item = e.target.closest('.gallery__item');
    if (!item) return;
    openMediaLightbox(item.dataset.path);
  });

  lightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeLightbox);
  videoLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeVideoLightbox);
  markdownLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeMarkdownLightbox);
  mediaInfoLightbox.querySelector('.modal__backdrop')?.addEventListener('click', closeMediaInfoLightbox);
  closeMediaInfoLightboxBtn?.addEventListener('click', closeMediaInfoLightbox);
  mediaInfoCopyPathBtn?.addEventListener('click', () => {
    if (currentMediaInfoPath) copyMediaPath(currentMediaInfoPath);
  });
  mediaInfoRevealPathBtn?.addEventListener('click', () => {
    if (currentMediaInfoPath) revealMediaPath(currentMediaInfoPath);
  });

  document.querySelectorAll('[data-lightbox-nav]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateMediaLightbox(btn.dataset.lightboxNav === 'next' ? 1 : -1);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
      closeVideoLightbox();
      closeMarkdownLightbox();
      closePromptPanel();
      closeMediaInfoLightbox();
    }
    if (isPromptPanelOpen()) return;
    if (e.key === 'ArrowLeft') {
      if (isMediaLightboxOpen()) navigateMediaLightbox(-1);
      else navigateToShot(prevShotBtn.dataset.shotId);
    }
    if (e.key === 'ArrowRight') {
      if (isMediaLightboxOpen()) navigateMediaLightbox(1);
      else navigateToShot(nextShotBtn.dataset.shotId);
    }
  });
}
// Double-click background to return to grid  document.querySelector(".detail-main").addEventListener("dblclick", (e) => {    // Only trigger on background clicks (not on interactive elements)    const interactive = e.target.closest("button, a, input, textarea, .gallery__item, .version-btn, .card__status");    if (!interactive) {      const url = shareToken ? `/share/${shareToken}` : "storyboard.html";      window.location.href = url;    }  });

// ============ SETTINGS MODAL ============

function openSettingsModal() {
  if (!settingsModal) return;

  // Sync current values from storyboard config
  if (storyboardData?.gridConfig) {
    const config = storyboardData.gridConfig;
    if (hideAiButtonsToggle) hideAiButtonsToggle.checked = config.hideAiButtons || false;
    if (hideCharactersToggle) hideCharactersToggle.checked = config.hideCharacters || false;
    if (hideLocationsToggle) hideLocationsToggle.checked = config.hideLocations || false;
    if (hideObjectsToggle) hideObjectsToggle.checked = config.hideObjects || false;
    if (columnsSlider) columnsSlider.value = config.columns || 10;
    if (columnsInput) columnsInput.value = config.columns || 10;
    if (statusToggle) statusToggle.checked = config.showStatus !== false;
    if (titleToggle) titleToggle.checked = config.showTitle !== false;
    if (videoLabelToggle) videoLabelToggle.checked = config.showVideoLabels !== false;
  }

  settingsModal.classList.add('active');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeSettingsModal() {
  if (!settingsModal) return;
  settingsModal.classList.remove('active');
}

function switchSettingsTab(tabName) {
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.classList.toggle('settings-sidebar__item--active', btn.dataset.settingsTab === tabName);
  });
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.style.display = tab.id === `settings-tab-${tabName}` ? 'block' : 'none';
  });
}

async function handleVisibilityChange(key, value) {
  if (!storyboardData?.gridConfig) return;

  storyboardData.gridConfig[key] = value;
  applyVisibilitySettings();

  if (shareToken) return; // Don't save in share mode

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

async function handleColumnsChange(value) {
  if (!storyboardData?.gridConfig) return;

  const cols = parseInt(value) || 10;
  storyboardData.gridConfig.columns = cols;
  if (columnsSlider) columnsSlider.value = cols;
  if (columnsInput) columnsInput.value = cols;

  if (shareToken) return;

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

async function handleStatusToggleChange() {
  if (!storyboardData?.gridConfig) return;

  storyboardData.gridConfig.showStatus = statusToggle.checked;

  if (shareToken) return;

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

async function handleTitleToggleChange() {
  if (!storyboardData?.gridConfig) return;

  storyboardData.gridConfig.showTitle = titleToggle.checked;

  if (shareToken) return;

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

function bindSettingsEvents() {
  if (!settingsModal) return;

  // Open/close
  if (detailSettingsBtn) {
    detailSettingsBtn.addEventListener('click', openSettingsModal);
  }
  if (closeSettingsBtn) {
    closeSettingsBtn.addEventListener('click', closeSettingsModal);
  }

  // Backdrop click
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });

  // Tab switching
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
  });

  // Visibility toggles
  if (hideAiButtonsToggle) {
    hideAiButtonsToggle.addEventListener('change', () => handleVisibilityChange('hideAiButtons', hideAiButtonsToggle.checked));
  }
  if (hideCharactersToggle) {
    hideCharactersToggle.addEventListener('change', () => handleVisibilityChange('hideCharacters', hideCharactersToggle.checked));
  }
  if (hideLocationsToggle) {
    hideLocationsToggle.addEventListener('change', () => handleVisibilityChange('hideLocations', hideLocationsToggle.checked));
  }
  if (hideObjectsToggle) {
    hideObjectsToggle.addEventListener('change', () => handleVisibilityChange('hideObjects', hideObjectsToggle.checked));
  }

  // Columns
  if (columnsSlider) {
    columnsSlider.addEventListener('input', () => handleColumnsChange(columnsSlider.value));
  }
  if (columnsInput) {
    columnsInput.addEventListener('change', () => handleColumnsChange(columnsInput.value));
  }

  // Status/title toggles
  if (statusToggle) {
    statusToggle.addEventListener('change', handleStatusToggleChange);
  }
  if (titleToggle) {
    titleToggle.addEventListener('change', handleTitleToggleChange);
  }
  if (videoLabelToggle) {
    videoLabelToggle.addEventListener('change', () => handleVisibilityChange('showVideoLabels', videoLabelToggle.checked));
  }

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Ctrl+, or Cmd+, to open settings
    if ((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      openSettingsModal();
    }
    if (e.key === 'Escape' && settingsModal.classList.contains('active')) {
      closeSettingsModal();
    }
  });
}

// Initialize on DOM ready with auth
document.addEventListener('DOMContentLoaded', async () => {
  // Initialize auth
  await StoryboardAuth.initClerk();

  // Check if user is signed in (skip auth check in share mode)
  if (!StoryboardAuth.isShareMode()) {
    const isAuth = await StoryboardAuth.requireAuth();
    if (!isAuth) {
      // Sign-in flow started, don't continue loading
      return;
    }

    // Mount user button
    StoryboardAuth.mountUserButton('#clerk-user-button');
  }

  // Enable authenticated fetch for all API calls
  enableAuthFetch();

  // Bind settings events and initialize page
  bindSettingsEvents();
  init();
});
