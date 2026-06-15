/**
 * Grid View Logic for Storyboard Tool
 */

// State
let storyboardData = null;
let sortableInstance = null;
let benchSortableInstance = null;
let deleteTargetId = null;
let activeProject = null;
let shareMode = null; // null = admin mode, object = read-only share info

// DOM Elements
const grid = document.getElementById('storyboard-grid');
const benchSection = document.getElementById('bench-section');
const benchGrid = document.getElementById('bench-grid');
const benchCount = document.getElementById('bench-count');
const addShotModal = document.getElementById('add-shot-modal');
const addShotForm = document.getElementById('add-shot-form');
const shotTitleInput = document.getElementById('shot-title-input');
const cancelAddBtn = document.getElementById('cancel-add-btn');
const deleteModal = document.getElementById('delete-modal');
const deleteShotTitle = document.getElementById('delete-shot-title');
const deleteFolderCheckbox = document.getElementById('delete-folder-checkbox');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
const statusToggle = document.getElementById('storyboard-status-toggle');

// Project elements
const projectSelect = document.getElementById('project-select');
const projectTitle = document.getElementById('project-title');
const newProjectBtn = document.getElementById('new-project-btn');
const newProjectModal = document.getElementById('new-project-modal');
const newProjectForm = document.getElementById('new-project-form');
const projectNameInput = document.getElementById('project-name-input');
// const initialShotsInput = document.getElementById('initial-shots-input'); // REMOVED
const newProjectShotsSlider = document.getElementById('new-project-shots-slider');
const newProjectShotsInput = document.getElementById('new-project-shots-input');
const cancelProjectBtn = document.getElementById('cancel-project-btn');
const emptyCanvasBtn = document.getElementById('empty-canvas-btn');
const projectsFolderSettings = document.getElementById('projects-folder-settings');
const projectsFolderPath = document.getElementById('projects-folder-path');
const chooseProjectsFolderBtn = document.getElementById('choose-projects-folder-btn');

// Share elements
const shareBtn = document.getElementById('share-btn');
const shareModal = document.getElementById('share-modal');
const shareNameInput = document.getElementById('share-name-input');
const shareExpirySelect = document.getElementById('share-expiry-select');
const createShareBtn = document.getElementById('create-share-btn');
const shareList = document.getElementById('share-list');
const closeShareBtn = document.getElementById('close-share-btn');

// Snapshot elements
const snapshotsBtn = document.getElementById('snapshots-btn');
const exportManifestBtn = document.getElementById('export-manifest-btn');
const snapshotsModal = document.getElementById('snapshots-modal');
const snapshotNameInput = document.getElementById('snapshot-name-input');
const createSnapshotBtn = document.getElementById('create-snapshot-btn');
const snapshotList = document.getElementById('snapshot-list');
const closeSnapshotsBtn = document.getElementById('close-snapshots-btn');

// Settings elements
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const columnsSlider = document.getElementById('storyboard-columns-slider');
const columnsInput = document.getElementById('storyboard-columns-input');
const titleToggle = document.getElementById('storyboard-title-toggle');
const videoLabelToggle = document.getElementById('storyboard-video-label-toggle');
const headerSlider = document.getElementById('header-columns-slider');
const migrateAssetsBtn = document.getElementById('migrate-assets-btn');
const agentAccessUnavailable = document.getElementById('agent-access-unavailable');
const agentAccessPanel = document.getElementById('agent-access-panel');
const agentAccessToggle = document.getElementById('agent-access-toggle');
const agentAccessStatus = document.getElementById('agent-access-status');
const agentAccessUrl = document.getElementById('agent-access-url');
const copyAgentUrlBtn = document.getElementById('copy-agent-url-btn');
const startAgentPairingBtn = document.getElementById('start-agent-pairing-btn');
const cancelAgentPairingBtn = document.getElementById('cancel-agent-pairing-btn');
const agentPairingCard = document.getElementById('agent-pairing-card');
const agentPairingCode = document.getElementById('agent-pairing-code');
const agentPairingExpiry = document.getElementById('agent-pairing-expiry');
const agentList = document.getElementById('agent-list');
const agentTokenReveal = document.getElementById('agent-token-reveal');
const agentTokenValue = document.getElementById('agent-token-value');
const copyAgentTokenBtn = document.getElementById('copy-agent-token-btn');
const dismissAgentTokenBtn = document.getElementById('dismiss-agent-token-btn');

// Visibility toggles
const hideAiButtonsToggle = document.getElementById('hide-ai-buttons-toggle');
const hideCharactersToggle = document.getElementById('hide-characters-toggle');
const hideLocationsToggle = document.getElementById('hide-locations-toggle');
const hideObjectsToggle = document.getElementById('hide-objects-toggle');

let saveTimeout = null;
let agentAccessState = null;
let activePairingCode = null;

// Status cycle order
const STATUS_CYCLE = ['draft', 'in-progress', 'approved'];
const BENCH_PLACEMENT = 'bench';
const VIDEO_THUMBNAIL_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v']);
let activeVideoThumbnailReset = null;

function isBenchCard(card) {
  return card?.placement === BENCH_PLACEMENT || card?.isBenched === true;
}

function getMainCards() {
  return (storyboardData?.cards || []).filter(card => card && !isBenchCard(card));
}

function getBenchCards() {
  return (storyboardData?.cards || [])
    .filter(isBenchCard)
    .sort((a, b) => {
      const aPos = Number.isInteger(a.benchPosition) && a.benchPosition > 0 ? a.benchPosition : Number.MAX_SAFE_INTEGER;
      const bPos = Number.isInteger(b.benchPosition) && b.benchPosition > 0 ? b.benchPosition : Number.MAX_SAFE_INTEGER;
      return aPos - bPos;
    });
}

function normalizeBenchPositions() {
  getBenchCards().forEach((card, index) => {
    card.placement = BENCH_PLACEMENT;
    delete card.isBenched;
    card.gridPosition = 0;
    card.benchPosition = index + 1;
  });
}

function getNextBenchPosition() {
  return getBenchCards().reduce((max, card) => {
    return Number.isInteger(card.benchPosition) && card.benchPosition > max
      ? card.benchPosition
      : max;
  }, 0) + 1;
}

function moveCardDataToBench(card) {
  card.placement = BENCH_PLACEMENT;
  delete card.isBenched;
  card.gridPosition = 0;
  card.benchPosition = getNextBenchPosition();
  card.updatedAt = new Date().toISOString();
}

function moveCardDataToGrid(card) {
  delete card.placement;
  delete card.isBenched;
  delete card.benchPosition;
  card.updatedAt = new Date().toISOString();
}

function refreshIcons() {
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

/**
 * Initialize the application
 */
async function init() {
  Toast.init();
  Loading.init();

  try {
    Loading.show();

    // Check if this is a share view
    shareMode = await API.checkShareMode();

    if (shareMode) {
      // Read-only share mode
      document.body.classList.add('read-only-mode');
      addReadOnlyBanner();
      updateNavLinksForShare();

      projectTitle.textContent = shareMode.project;
      document.title = `${shareMode.project} - Storyboard (View Only)`;

      storyboardData = await API.getSharedStoryboard(shareMode.token);
    } else {
      // Admin mode - load projects first
      await loadProjects();
      storyboardData = await API.getStoryboard();
    }

    applyGridConfig();
    renderGrid();

    if (!shareMode) {
      initSortable();
    }

    bindEvents();
  } catch (err) {
    console.error('Failed to initialize:', err);
    Toast.error('Failed to load storyboard');
  } finally {
    Loading.hide();
  }
}

// Project list and functionality
const projectListContainer = document.getElementById('project-list-container');
const deleteProjectModal = document.getElementById('delete-project-modal');
const confirmDeleteProjectBtn = document.getElementById('confirm-delete-project-btn');
const cancelDeleteProjectBtn = document.getElementById('cancel-delete-project-btn');
const deleteProjectNameSpan = document.getElementById('delete-project-name');

// Rename project elements
const renameProjectModal = document.getElementById('rename-project-modal');
const renameProjectForm = document.getElementById('rename-project-form');
const renameProjectInput = document.getElementById('rename-project-input');
const renameProjectOldName = document.getElementById('rename-project-old-name');
const cancelRenameProjectBtn = document.getElementById('cancel-rename-project-btn');

let projectToDelete = null;

/**
 * Add read-only banner for share views
 */
function addReadOnlyBanner() {
  const banner = document.createElement('div');
  banner.className = 'read-only-banner';
  banner.innerHTML = `Viewing: ${shareMode.shareName} (Read-only)`;
  document.body.insertBefore(banner, document.body.firstChild);
}

/**
 * Update navigation links to preserve share token
 */
function updateNavLinksForShare() {
  if (!shareMode) return;
  const navLinks = document.querySelectorAll('.main-nav__link');
  navLinks.forEach(link => {
    const href = link.getAttribute('href');
    if (href.includes('storyboard')) {
      link.setAttribute('href', `/share/${shareMode.token}`);
    } else if (href.includes('characters')) {
      link.setAttribute('href', `/share/${shareMode.token}/characters`);
    } else if (href.includes('locations')) {
      link.setAttribute('href', `/share/${shareMode.token}/locations`);
    } else if (href.includes('objects')) {
      link.setAttribute('href', `/share/${shareMode.token}/objects`);
    }
  });
}

/**
 * Get asset path with share prefix if in share mode
 */
function getAssetPath(relativePath) {
  if (shareMode) {
    return `/share/${shareMode.token}/${relativePath}`;
  }
  return `/${relativePath}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text || '';
  return div.innerHTML;
}

function escapeAttribute(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

function getPathExtension(pathValue) {
  const pathWithoutQuery = String(pathValue || '').split('?')[0];
  const filename = pathWithoutQuery.split('/').pop() || '';
  const extension = filename.includes('.') ? filename.split('.').pop() : '';
  return extension.toLowerCase();
}

function isVideoThumbnailPath(pathValue) {
  return VIDEO_THUMBNAIL_EXTENSIONS.has(getPathExtension(pathValue));
}

function renderCardThumbnail(card) {
  if (!card.thumbnailPath) return '';

  const assetPath = getAssetPath(card.thumbnailPath);
  const safeAssetPath = escapeAttribute(assetPath);
  const safeTitle = escapeAttribute(card.title || 'Shot thumbnail');

  if (isVideoThumbnailPath(card.thumbnailPath)) {
    const thumbnailTime = Number.isFinite(Number(card.thumbnailTime)) ? Number(card.thumbnailTime) : 0;
    const posterHtml = card.thumbnailPosterPath
      ? `<img class="card__thumbnail card__thumbnail-poster" src="${escapeAttribute(getAssetPath(card.thumbnailPosterPath))}" alt="" aria-hidden="true" loading="lazy">`
      : '';

    return `
      <video class="card__thumbnail card__thumbnail--video"
             src="${safeAssetPath}"
             muted
             playsinline
             preload="metadata"
             aria-label="${safeTitle} video thumbnail"
             data-thumbnail-time="${thumbnailTime}"
             data-video-thumbnail></video>
      ${posterHtml}
      <span class="card__thumbnail-scrub-indicator" aria-hidden="true"></span>
    `;
  }

  return `<img class="card__thumbnail" src="${safeAssetPath}" alt="${safeTitle}" loading="lazy">`;
}

function clampRatio(value) {
  return Math.min(1, Math.max(0, value));
}

function seekVideoThumbnail(video, time) {
  try {
    video.currentTime = time;
  } catch (err) {
    // Some codecs reject seeks until enough metadata is available.
  }
}

function setupVideoThumbnailScrub(cardEl) {
  const video = cardEl.querySelector('[data-video-thumbnail]');
  const imageArea = cardEl.querySelector('.card__image-area');
  if (!video || !imageArea) return;

  const indicator = cardEl.querySelector('.card__thumbnail-scrub-indicator');
  const poster = cardEl.querySelector('.card__thumbnail-poster');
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
      seekVideoThumbnail(video, pendingTime);
      pendingTime = null;
    });
  };

  const handleDocumentMouseMove = (e) => {
    if (!cardEl.contains(e.target)) {
      resetPreview();
    }
  };

  function setScrubbingActive(active) {
    if (!active) {
      if (!isScrubbing) return;

      isScrubbing = false;
      imageArea.classList.remove('card__image-area--scrubbing');
      document.removeEventListener('mousemove', handleDocumentMouseMove);

      if (activeVideoThumbnailReset === resetPreview) {
        activeVideoThumbnailReset = null;
      }
      return;
    }

    if (activeVideoThumbnailReset && activeVideoThumbnailReset !== resetPreview) {
      activeVideoThumbnailReset();
    }

    if (!isScrubbing) {
      isScrubbing = true;
      activeVideoThumbnailReset = resetPreview;
      document.addEventListener('mousemove', handleDocumentMouseMove);
    }

    imageArea.classList.add('card__image-area--scrubbing');
  }

  function resetPreview() {
    setScrubbingActive(false);
    imageArea.classList.remove('card__image-area--scrubbing');
    if (indicator) {
      indicator.style.opacity = '0';
      indicator.style.transform = 'scaleX(0)';
    }
    if (poster) poster.style.opacity = '1';
    video.pause();

    if (video.readyState > 0) {
      scheduleSeek(restingTime);
    }
  }

  video.addEventListener('loadedmetadata', () => {
    seekVideoThumbnail(video, restingTime);
  }, { once: true });

  imageArea.addEventListener('mousemove', (e) => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;

    const rect = imageArea.getBoundingClientRect();
    const ratio = clampRatio((e.clientX - rect.left) / rect.width);
    const targetTime = ratio * Math.max(video.duration - 0.04, 0);

    setScrubbingActive(true);
    if (indicator) {
      indicator.style.opacity = '1';
      indicator.style.transform = `scaleX(${ratio})`;
    }
    if (poster) poster.style.opacity = '0';
    scheduleSeek(targetTime);
  });

  imageArea.addEventListener('mouseleave', resetPreview);
  cardEl.addEventListener('mouseleave', resetPreview);
  cardEl.addEventListener('pointerleave', resetPreview);
}

/**
 * Load and render project list in settings
 */
async function loadProjects() {
  try {
    const data = await API.getProjects();
    activeProject = data.active;

    // Persist to localStorage for detail pages
    localStorage.setItem('activeStoryboardProject', activeProject);

    // Update title
    projectTitle.textContent = activeProject;
    document.title = `${activeProject} - Storyboard`;

    // Render list if container exists
    if (projectListContainer) {
      renderProjectList(data.projects, activeProject);
    }

    await loadProjectsFolder();
  } catch (err) {
    console.error('Failed to load projects:', err);
    Toast.error('Failed to load project list');
  }
}

async function loadProjectsFolder() {
  if (!window.electronAPI?.isElectron || !projectsFolderSettings || !projectsFolderPath) return;

  projectsFolderSettings.style.display = '';

  try {
    const data = await window.electronAPI.getProjectsDir();
    const projectLabel = data.activeProject ? `${data.activeProject} in ` : '';
    projectsFolderPath.textContent = data.projectsDir
      ? `${projectLabel}${data.projectsDir}`
      : 'No project selected';
  } catch (err) {
    console.error('Failed to load projects folder:', err);
    projectsFolderPath.textContent = 'Unable to read current folder';
  }
}

async function chooseProjectsFolder() {
  if (!window.electronAPI?.chooseProjectsDir) return;

  try {
    Loading.show();
    const result = await window.electronAPI.chooseProjectsDir();
    if (!result.success) {
      if (!result.canceled) {
        Toast.error(result.error || 'Selected folder is not a Storyboard Tool project');
      }
      return;
    }

    if (projectsFolderPath) {
      projectsFolderPath.textContent = `${result.activeProject} in ${result.projectsDir}`;
    }

    await loadProjects();
    storyboardData = await API.getStoryboard();
    applyGridConfig();
    renderGrid();
    initSortable();
    Toast.success(`Opened ${result.activeProject}`);
  } catch (err) {
    console.error('Failed to choose projects folder:', err);
    Toast.error('Failed to link projects folder');
  } finally {
    Loading.hide();
  }
}

/**
 * Render the project list UI
 */
function renderProjectList(projects, currentActive) {
  projectListContainer.innerHTML = '';

  projects.forEach(name => {
    const isActive = name === currentActive;

    // Create Item
    const item = document.createElement('div');
    item.className = `settings-project-item ${isActive ? 'active' : ''}`;

    // Project Name (Click to switch)
    const nameEl = document.createElement('span');
    nameEl.className = 'settings-project-name';
    nameEl.textContent = name;
    nameEl.onclick = () => !isActive && switchProject(name);
    item.appendChild(nameEl);

    // Actions Wrapper
    const actions = document.createElement('div');
    actions.className = 'settings-project-actions';

    // Active Badge + Rename button
    if (isActive) {
      const badge = document.createElement('span');
      badge.style.fontSize = '0.75rem';
      badge.style.color = 'var(--accent-gold)';
      badge.style.marginRight = '8px';
      badge.textContent = 'Active';
      actions.appendChild(badge);

      // Rename button for active project
      const renameBtn = document.createElement('button');
      renameBtn.className = 'settings-project-delete';
      renameBtn.innerHTML = '<i data-lucide="pencil" style="width: 16px; height: 16px;"></i>';
      renameBtn.title = 'Rename Project';
      renameBtn.onclick = (e) => {
        e.stopPropagation();
        openRenameProjectModal(name);
      };
      actions.appendChild(renameBtn);
    }
    // Rename + Delete buttons (for non-active projects)
    else {
      const renameBtn = document.createElement('button');
      renameBtn.className = 'settings-project-delete';
      renameBtn.innerHTML = '<i data-lucide="pencil" style="width: 16px; height: 16px;"></i>';
      renameBtn.title = 'Rename Project';
      renameBtn.onclick = (e) => {
        e.stopPropagation();
        openRenameProjectModal(name);
      };
      actions.appendChild(renameBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'settings-project-delete';
      deleteBtn.innerHTML = '<i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>';
      deleteBtn.title = 'Delete Project';
      deleteBtn.onclick = (e) => {
        e.stopPropagation();
        openDeleteProjectModal(name);
      };
      actions.appendChild(deleteBtn);
    }

    item.appendChild(actions);
    projectListContainer.appendChild(item);
  });

  // Re-initialize icons for the new elements
  lucide.createIcons();
}

/**
 * Switch to a different project
 */
async function switchProject(name) {
  if (name === activeProject) return;

  try {
    Loading.show();
    await API.switchProject(name);
    activeProject = name;

    // Persist to localStorage for detail pages
    localStorage.setItem('activeStoryboardProject', name);

    projectTitle.textContent = name;
    document.title = `${name} - Storyboard`;

    // Reload storyboard data
    storyboardData = await API.getStoryboard();
    applyGridConfig();
    renderGrid();
    initSortable();
    
    // Refresh list UI
    loadProjects();

    Toast.success(`Switched to ${name}`);
  } catch (err) {
    console.error('Failed to switch project:', err);
    Toast.error('Failed to switch project');
    loadProjects(); // Reset UI
  } finally {
    Loading.hide();
  }
}

/**
 * Open new project modal (closes settings first)
 */
function openNewProjectModal() {
  closeSettingsModal();
  projectNameInput.value = '';
  // Reset slider/input
  if (newProjectShotsSlider) newProjectShotsSlider.value = 50;
  if (newProjectShotsInput) newProjectShotsInput.value = 50;
  newProjectModal.classList.add('active');
  projectNameInput.focus();
}

/**
 * Close new project modal
 */
function closeNewProjectModal() {
  newProjectModal.classList.remove('active');
}

/**
 * Open Delete Project Modal
 */
function openDeleteProjectModal(name) {
  closeSettingsModal(); // Ensure settings are closed first
  projectToDelete = name;
  deleteProjectNameSpan.textContent = name;
  deleteProjectModal.classList.add('active');
}

/**
 * Close Delete Project Modal
 */
function closeDeleteProjectModal() {
  deleteProjectModal.classList.remove('active');
  projectToDelete = null;
}

/**
 * Handle Project Deletion
 */
async function handleDeleteProject() {
  if (!projectToDelete) return;
  
  try {
    Loading.show();
    await API.deleteProject(projectToDelete);
    Toast.success(`Project "${projectToDelete}" deleted`);
    
    closeDeleteProjectModal();
    loadProjects(); // Refresh list
  } catch (err) {
    console.error('Failed to delete project:', err);
    Toast.error(err.message || 'Failed to delete project');
  } finally {
    Loading.hide();
  }
}

/**
 * Open Rename Project Modal
 */
function openRenameProjectModal(name) {
  closeSettingsModal();
  renameProjectOldName.value = name;
  renameProjectInput.value = name;
  renameProjectModal.classList.add('active');
  renameProjectInput.focus();
  renameProjectInput.select();
}

/**
 * Close Rename Project Modal
 */
function closeRenameProjectModal() {
  renameProjectModal.classList.remove('active');
  renameProjectOldName.value = '';
  renameProjectInput.value = '';
}

/**
 * Handle Project Rename
 */
async function handleRenameProject(e) {
  if (e) e.preventDefault();

  const oldName = renameProjectOldName.value;
  const newName = renameProjectInput.value.trim();

  if (!oldName || !newName || oldName === newName) {
    closeRenameProjectModal();
    return;
  }

  try {
    Loading.show();
    const result = await API.renameProject(oldName, newName);

    // If the renamed project was active, update the title
    if (activeProject === oldName) {
      activeProject = result.newName;
      projectTitle.textContent = result.newName;
      document.title = `${result.newName} - Storyboard`;
    }

    Toast.success(`Renamed to "${result.newName}"`);
    closeRenameProjectModal();
    openSettingsModal(); // Re-open settings
    loadProjects(); // Refresh list
  } catch (err) {
    console.error('Failed to rename project:', err);
    Toast.error(err.message || 'Failed to rename project');
  } finally {
    Loading.hide();
  }
}

/**
 * Handle new project form submission
 */
async function handleNewProject(e, emptyCanvas = false) {
  if (e) e.preventDefault();

  const name = projectNameInput.value.trim();
  if (!name) return;

  const val = parseInt(newProjectShotsInput.value);
  const initialSlots = emptyCanvas ? 0 : (isNaN(val) ? 50 : val);

  try {
    Loading.show();
    await API.createProject(name, initialSlots);

    // Add to dropdown and switch to it
    // projectSelect.appendChild(option); // REMOVED: Element no longer exists

    closeNewProjectModal();
    await switchProject(name);

    Toast.success(`Created "${name}"`);
  } catch (err) {
    console.error('Failed to create project:', err);
    Toast.error(err.message || 'Failed to create project');
  } finally {
    Loading.hide();
  }
}

/**
 * Apply grid configuration from data
 */
function applyGridConfig() {
  const { columns } = storyboardData.gridConfig;

  if (columnsSlider) columnsSlider.value = columns;
  if (columnsInput) columnsInput.value = columns;
  if (headerSlider) headerSlider.value = 13 - columns;
  if (statusToggle) statusToggle.checked = storyboardData.gridConfig.showStatus !== false;
  if (titleToggle) titleToggle.checked = storyboardData.gridConfig.showTitle !== false;
  if (videoLabelToggle) videoLabelToggle.checked = storyboardData.gridConfig.showVideoLabels !== false;
  
  // Visibility toggles
  if (hideAiButtonsToggle) hideAiButtonsToggle.checked = storyboardData.gridConfig.hideAiButtons || false;
  if (hideCharactersToggle) hideCharactersToggle.checked = storyboardData.gridConfig.hideCharacters || false;
  if (hideLocationsToggle) hideLocationsToggle.checked = storyboardData.gridConfig.hideLocations || false;
  if (hideObjectsToggle) hideObjectsToggle.checked = storyboardData.gridConfig.hideObjects || false;

  updateGridStyles();
}

/**
 * Update grid CSS based on config
 */
function updateGridStyles() {
  const columns = storyboardData?.gridConfig?.columns || 10;
  document.documentElement.style.setProperty('--grid-columns', columns);
  const grids = [grid, benchGrid].filter(Boolean);

  // Status visibility
  grids.forEach(targetGrid => {
    targetGrid.classList.toggle('hide-status', storyboardData?.gridConfig?.showStatus === false);
  });

  // Title visibility
  grids.forEach(targetGrid => {
    targetGrid.classList.toggle('hide-titles', storyboardData?.gridConfig?.showTitle === false);
  });

  // Video indicator visibility
  grids.forEach(targetGrid => {
    targetGrid.classList.toggle('hide-video-labels', storyboardData?.gridConfig?.showVideoLabels === false);
  });
  
  // Visibility toggles - apply to document.body for global effect
  document.body.classList.toggle('hide-ai-buttons', storyboardData?.gridConfig?.hideAiButtons || false);
  document.body.classList.toggle('hide-characters-nav', storyboardData?.gridConfig?.hideCharacters || false);
  document.body.classList.toggle('hide-locations-nav', storyboardData?.gridConfig?.hideLocations || false);
  document.body.classList.toggle('hide-objects-nav', storyboardData?.gridConfig?.hideObjects || false);
}


/**
 * Render the grid with cards and empty slots
 */
function renderGrid() {
  grid.innerHTML = '';

  const totalSlots = storyboardData.gridConfig.totalSlots;
  const cardsByPosition = new Map();

  // Index cards by position
  getMainCards().forEach(card => {
    cardsByPosition.set(card.gridPosition, card);
  });

  // Render all slots
  for (let i = 1; i <= totalSlots; i++) {
    const card = cardsByPosition.get(i);
    if (card) {
      grid.appendChild(createCardElement(card, i));
    } else {
      grid.appendChild(createEmptySlot(i));
    }
  }

  // Add the "+" card at the end to add new slot (like characters page)
  if (!shareMode) {
    grid.appendChild(createAddSlotCard());
  }

  renderBenchGrid();
  refreshIcons();
}

function renderBenchGrid() {
  if (!benchGrid) return;

  const benchCards = getBenchCards();
  benchGrid.innerHTML = '';
  benchGrid.classList.toggle('storyboard-grid--bench-empty', benchCards.length === 0);

  if (benchSection) {
    benchSection.hidden = Boolean(shareMode && benchCards.length === 0);
  }

  if (benchCount) {
    benchCount.textContent = `${benchCards.length} ${benchCards.length === 1 ? 'shot' : 'shots'}`;
  }

  benchCards.forEach((card, index) => {
    benchGrid.appendChild(createCardElement(card, index + 1, { isBench: true }));
  });
}

/**
 * Create a card element
 */
function createCardElement(card, position, options = {}) {
  const isBench = options.isBench === true;
  const videoCount = Number.isInteger(card.videoCount) ? card.videoCount : (card.hasVideos ? 1 : 0);
  const el = document.createElement('div');
  el.className = `card${isBench ? ' card--bench' : ''}`;
  if (isVideoThumbnailPath(card.thumbnailPath)) {
    el.classList.add('card--video-thumbnail');
  }
  if (videoCount > 0) {
    el.classList.add('card--has-video');
    el.title = `${videoCount} video${videoCount === 1 ? '' : 's'} in this shot`;
  }
  el.dataset.id = card.id;
  el.dataset.position = position;
  el.dataset.placement = isBench ? BENCH_PLACEMENT : 'grid';
  if (card.folderName) {
    el.dataset.folderName = card.folderName;
  }

  // Determine thumbnail
  const thumbnailHtml = renderCardThumbnail(card);

  // Status label
  const statusLabel = card.status.replace('-', ' ');
  const positionLabel = isBench ? `B${position}` : position;
  const titleLabel = card.title || 'Untitled';
  const actionButtonsHtml = shareMode ? '' : `
        <button class="card__action-btn ${isBench ? 'card__action-btn--restore' : 'card__action-btn--bench'}" title="${isBench ? 'Restore to grid' : 'Move to bench'}" data-action="${isBench ? 'restore-from-bench' : 'move-to-bench'}">
          <i data-lucide="${isBench ? 'undo-2' : 'archive'}"></i>
        </button>
        <button class="card__action-btn card__action-btn--delete" title="Delete shot" data-action="delete">
          <i data-lucide="trash-2"></i>
        </button>
  `;


  el.innerHTML = `
    <div class="card__image-area">
      ${thumbnailHtml}
      <span class="card__status card__status--${card.status}" data-action="cycle-status" title="Click to change status">
        ${statusLabel}
      </span>
      <div class="card__actions">
        ${actionButtonsHtml}
      </div>
    </div>
    <div class="card__caption">
      <span class="card__position">${positionLabel}</span>
      <span class="card__title">${escapeHtml(titleLabel)}</span>
    </div>
    ${shareMode || isBench ? '' : `
      <span class="card__insert-zone" data-action="insert-after" title="Insert shot after"></span>
      <button class="card__insert-after" data-action="insert-after" tabindex="-1" title="Insert shot after">+</button>
    `}
  `;

  setupVideoThumbnailScrub(el);

  // Enable drag and drop upload
  API.setDragDropHandlers(el, card.id, 'shots', async (id) => {
    // Refresh grid to show new thumbnail
    const updated = await API.getStoryboard();
    storyboardData = updated;
    applyGridConfig();
    renderGrid();
    initSortable();
  });

  // Click to open detail page (or Ctrl+click to edit title)
  el.addEventListener('click', (e) => {
    // Don't navigate if clicking action buttons
    if (e.target.closest('[data-action]')) return;

    // In share mode, just navigate without edit options
    if (shareMode) {
      window.location.href = `/storyboard-detail.html?shot=${encodeURIComponent(card.id)}&share=${shareMode.token}`;
      return;
    }

    // Ctrl+click to edit title inline
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      startInlineEdit(card.id, el);
      return;
    }

    window.location.href = `storyboard-detail.html?shot=${encodeURIComponent(card.id)}`;
  });

  // Status cycling
  const statusEl = el.querySelector('[data-action="cycle-status"]');
  if (statusEl) {
    statusEl.addEventListener('click', async (e) => {
      e.stopPropagation();
      await cycleStatus(card.id);
    });
  }

  // Delete button
  const deleteBtn = el.querySelector('[data-action="delete"]');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openDeleteModal(card.id, card.title);
    });
  }

  const moveToBenchBtn = el.querySelector('[data-action="move-to-bench"]');
  if (moveToBenchBtn) {
    moveToBenchBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await moveCardToBench(card.id);
    });
  }

  const restoreBtn = el.querySelector('[data-action="restore-from-bench"]');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await restoreCardFromBench(card.id);
    });
  }

  // Insert-after: both the visible button and the larger invisible hover zone
  el.querySelectorAll('[data-action="insert-after"]').forEach(insertEl => {
    insertEl.addEventListener('click', (e) => {
      e.stopPropagation();
      openInsertModal(position + 1);
    });
  });

  return el;
}

/**
 * Create an empty slot element
 */
function createEmptySlot(position) {
  const el = document.createElement('div');
  el.className = 'card card--empty';
  el.dataset.position = position;
  el.dataset.empty = 'true';

  el.innerHTML = `
    <div class="card__image-area">
      <div class="card__empty-content">
        <span class="card__empty-number">${position}</span>
      </div>
      <div class="card__actions">
        <button class="card__action-btn card__action-btn--delete" title="Remove empty slot" data-action="remove-slot">
          ✕
        </button>
      </div>
    </div>
    ${shareMode ? '' : `
      <span class="card__insert-zone" data-action="insert-after" title="Insert shot after"></span>
      <button class="card__insert-after" data-action="insert-after" tabindex="-1" title="Insert shot after">+</button>
    `}
  `;

  // Single-click to add shot at this position
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-action]')) return;
    if (shareMode) return;
    openAddModal(position);
  });

  // Delete button for empty slot
  const deleteBtn = el.querySelector('[data-action="remove-slot"]');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeSlotAtPosition(position);
    });
  }

  // Insert-after: both the visible button and the larger invisible hover zone
  el.querySelectorAll('[data-action="insert-after"]').forEach(insertEl => {
    insertEl.addEventListener('click', (e) => {
      e.stopPropagation();
      openInsertModal(position + 1);
    });
  });

  // Drag and drop image to create new shot
  if (!shareMode) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('card--drag-hover');
    });

    el.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && !el.contains(e.relatedTarget)) {
        el.classList.remove('card--drag-hover');
      }
    });

    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('card--drag-hover');

      const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
      if (files.length === 0) return;

      // Store the files and position for after naming
      pendingDropFiles = files;
      openAddModal(position);
    });
  }

  return el;
}

// Store files dropped on empty slot
let pendingDropFiles = null;

/**
 * Close a grid position and shift later cards down by one.
 */
function closeGridSlot(position) {
  getMainCards().forEach(card => {
    if (card.gridPosition > position) {
      card.gridPosition--;
    }
  });

  storyboardData.gridConfig.totalSlots = Math.max(0, storyboardData.gridConfig.totalSlots - 1);
}

/**
 * Create the "+" card at end of grid to add new slot
 */
function createAddSlotCard() {
  const el = document.createElement('div');
  el.className = 'card card--empty card--add-new';
  el.dataset.action = 'add-slot';
  el.title = 'Add a new slot';

  el.innerHTML = `
    <div class="card__empty-content">
      <span class="card__empty-plus" style="font-size: 3rem;">+</span>
    </div>
  `;

  el.addEventListener('click', () => {
    addSlot();
  });

  return el;
}

/**
 * Remove an empty slot at a specific position
 */
async function removeSlotAtPosition(position) {
  const totalSlots = storyboardData.gridConfig.totalSlots;
  if (totalSlots <= 1) {
    Toast.error('Cannot remove the last slot');
    return;
  }

  // Check if this slot has a card
  const hasCard = getMainCards().some(c => c.gridPosition === position);
  if (hasCard) {
    Toast.error('Cannot remove slot with a card');
    return;
  }

  closeGridSlot(position);
  renderGrid();
  initSortable();

  try {
    await API.saveStoryboard(storyboardData);
    Toast.success('Slot removed');
  } catch (err) {
    console.error('Failed to save:', err);
    Toast.error('Failed to save');
  }
}

/**
 * Initialize SortableJS for drag-and-drop reordering
 */
function initSortable() {
  if (sortableInstance) {
    sortableInstance.destroy();
    sortableInstance = null;
  }
  if (benchSortableInstance) {
    benchSortableInstance.destroy();
    benchSortableInstance = null;
  }

  const sortableGroup = {
    name: 'storyboard-shots',
    pull: true,
    put: true
  };

  sortableInstance = new Sortable(grid, {
    animation: 150,
    group: sortableGroup,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.card--add-new, .card--empty, [data-action]',
    onEnd: handleDragEnd
  });

  if (benchGrid) {
    benchSortableInstance = new Sortable(benchGrid, {
      animation: 150,
      group: sortableGroup,
      ghostClass: 'sortable-ghost',
      chosenClass: 'sortable-chosen',
      filter: '[data-action]',
      onEnd: handleDragEnd
    });
  }
}

/**
 * Handle drag end - update positions
 */
async function handleDragEnd(evt) {
  const movedCard = storyboardData.cards.find(card => card.id === evt.item?.dataset?.id);
  const movedToBench = benchGrid && evt.to === benchGrid;
  const movedToGrid = evt.to === grid;
  const movedFromBench = benchGrid && evt.from === benchGrid;

  if (movedCard) {
    if (movedToBench) {
      moveCardDataToBench(movedCard);
    } else if (movedToGrid) {
      moveCardDataToGrid(movedCard);
    }
  }

  // Sortable can insert a card after the trailing "+" add-slot card.
  // Keep that control outside the counted storyboard slots before saving.
  const addSlotCard = grid.querySelector('.card--add-new');
  if (addSlotCard) {
    grid.appendChild(addSlotCard);
  }

  // Update positions based on DOM order
  const newPositions = new Map();
  const slotElements = Array.from(grid.children).filter(el => !el.classList.contains('card--add-new'));
  storyboardData.gridConfig.totalSlots = slotElements.length;

  // Assign positions based on current grid order, ignoring the trailing add-slot control.
  slotElements.forEach((el, index) => {
    if (!el.dataset.empty) {
      newPositions.set(el.dataset.id, index + 1);
    }
  });

  const mainCards = getMainCards();
  if (newPositions.size !== mainCards.length) {
    console.error('Failed to map all cards after reorder:', {
      expected: mainCards.length,
      mapped: newPositions.size
    });
    Toast.error('Failed to save order');
    renderGrid();
    initSortable();
    return;
  }

  // Update card data
  mainCards.forEach(card => {
    if (newPositions.has(card.id)) {
      card.gridPosition = newPositions.get(card.id);
    }
  });

  if (benchGrid) {
    Array.from(benchGrid.children).forEach((el, index) => {
      const card = storyboardData.cards.find(item => item.id === el.dataset.id);
      if (card && isBenchCard(card)) {
        card.benchPosition = index + 1;
      }
    });
  }
  normalizeBenchPositions();

  // Save and re-render
  try {
    const response = await API.saveStoryboard(storyboardData);
    // Update local data with renamed folders from server
    if (response.cards) {
      storyboardData.cards = response.cards;
    }
    if (response.gridConfig) {
      storyboardData.gridConfig = response.gridConfig;
    }
    renderGrid();
    initSortable();
    if (movedFromBench && movedToBench) {
      Toast.success('Bench order saved');
    } else if (movedToBench) {
      Toast.success('Moved to bench');
    } else if (movedFromBench && movedToGrid) {
      Toast.success('Restored to grid');
    } else {
      Toast.success('Order saved');
    }
  } catch (err) {
    console.error('Failed to save order:', err);
    Toast.error('Failed to save order');
    renderGrid();
    initSortable();
  }
}

/**
 * Start inline title editing on a card
 */
function startInlineEdit(cardId, cardEl) {
  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card) return;

  const titleEl = cardEl.querySelector('.card__title');
  const currentTitle = card.title;

  // Create input element
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'card__title-input';
  input.value = currentTitle;

  // Replace title with input
  titleEl.style.display = 'none';
  titleEl.parentNode.insertBefore(input, titleEl.nextSibling);
  input.focus();
  input.select();

  // Save function
  const saveEdit = async () => {
    const newTitle = input.value.trim();

    if (newTitle && newTitle !== currentTitle) {
      try {
        const response = await API.updateTitle(card.id, newTitle);
        card.title = newTitle;
        card.updatedAt = new Date().toISOString();
        // Update folderName from server response
        if (response.folderName) {
          card.folderName = response.folderName;
        }
        Toast.success('Title updated');
      } catch (err) {
        console.error('Failed to save title:', err);
        Toast.error('Failed to save title');
      }
    }

    // Clean up and re-render
    renderGrid();
    initSortable();
  };

  // Cancel function
  const cancelEdit = () => {
    renderGrid();
    initSortable();
  };

  // Event listeners
  input.addEventListener('blur', saveEdit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.blur();
    } else if (e.key === 'Escape') {
      input.removeEventListener('blur', saveEdit);
      cancelEdit();
    }
  });

  // Prevent click from bubbling (would navigate to detail page)
  input.addEventListener('click', (e) => e.stopPropagation());
}

/**
 * Cycle card status
 */
async function cycleStatus(cardId) {
  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card) return;

  const currentIndex = STATUS_CYCLE.indexOf(card.status);
  const nextIndex = (currentIndex + 1) % STATUS_CYCLE.length;
  card.status = STATUS_CYCLE[nextIndex];
  card.updatedAt = new Date().toISOString();

  try {
    await API.saveStoryboard(storyboardData);
    renderGrid();
    initSortable();
  } catch (err) {
    console.error('Failed to update status:', err);
    Toast.error('Failed to update status');
  }
}

async function moveCardToBench(cardId) {
  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card || isBenchCard(card)) return;

  const previousPosition = card.gridPosition;
  moveCardDataToBench(card);
  closeGridSlot(previousPosition);
  normalizeBenchPositions();
  renderGrid();
  initSortable();

  try {
    const response = await API.saveStoryboard(storyboardData);
    if (response.cards) {
      storyboardData.cards = response.cards;
    }
    if (response.gridConfig) {
      storyboardData.gridConfig = response.gridConfig;
    }
    renderGrid();
    initSortable();
    Toast.success('Moved to bench');
  } catch (err) {
    console.error('Failed to move shot to bench:', err);
    Toast.error('Failed to move to bench');
    storyboardData = await API.getStoryboard();
    applyGridConfig();
    renderGrid();
    initSortable();
  }
}

async function restoreCardFromBench(cardId) {
  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card || !isBenchCard(card)) return;

  moveCardDataToGrid(card);
  storyboardData.gridConfig.totalSlots++;
  card.gridPosition = storyboardData.gridConfig.totalSlots;
  normalizeBenchPositions();
  renderGrid();
  initSortable();

  try {
    const response = await API.saveStoryboard(storyboardData);
    if (response.cards) {
      storyboardData.cards = response.cards;
    }
    if (response.gridConfig) {
      storyboardData.gridConfig = response.gridConfig;
    }
    renderGrid();
    initSortable();
    Toast.success('Restored to grid');
  } catch (err) {
    console.error('Failed to restore shot from bench:', err);
    Toast.error('Failed to restore from bench');
    storyboardData = await API.getStoryboard();
    applyGridConfig();
    renderGrid();
    initSortable();
  }
}

/**
 * Open add shot modal
 */
let pendingPosition = null;
// When set, the new card is inserted at this position; later cards shift down
// and totalSlots is incremented. Distinct from pendingPosition (empty-slot fill).
let pendingInsertPosition = null;

function openAddModal(position = null) {
  pendingPosition = position;
  shotTitleInput.value = '';
  addShotModal.classList.add('active');
  shotTitleInput.focus();
}

function openInsertModal(position) {
  pendingInsertPosition = position;
  shotTitleInput.value = '';
  addShotModal.classList.add('active');
  shotTitleInput.focus();
}

/**
 * Close add shot modal
 */
function closeAddModal() {
  addShotModal.classList.remove('active');
  pendingPosition = null;
  pendingInsertPosition = null;
  pendingDropFiles = null;
}

/**
 * Handle add shot form submission
 */
async function handleAddShot(e) {
  e.preventDefault();

  const title = shotTitleInput.value.trim();
  if (!title) return;

  // Capture pending files before closing modal
  const filesToUpload = pendingDropFiles;
  pendingDropFiles = null;

  try {
    Loading.show();
    const newCard = await API.createShot(title);

    if (pendingInsertPosition !== null) {
      // Insert mode: shift later cards down by one and add a new slot
      const insertPos = pendingInsertPosition;
      getMainCards().forEach(card => {
        if (card.gridPosition >= insertPos) card.gridPosition++;
      });
      storyboardData.gridConfig.totalSlots++;
      newCard.gridPosition = insertPos;
    } else if (pendingPosition !== null) {
      // Fill mode: place into an existing empty slot, no shifting
      newCard.gridPosition = pendingPosition;
    }

    storyboardData.cards.push(newCard);
    const response = await API.saveStoryboard(storyboardData);
    // Update with server-returned data (includes renamed folders)
    if (response.cards) {
      storyboardData.cards = response.cards;
    }
    if (response.gridConfig) {
      storyboardData.gridConfig = response.gridConfig;
    }

    // If files were dropped on empty slot, upload them now
    if (filesToUpload && filesToUpload.length > 0) {
      try {
        const uploadResult = await API.uploadFiles(newCard.id, 'images', filesToUpload);
        if (uploadResult && uploadResult.files && uploadResult.files.length > 0) {
          // Set the first uploaded image as thumbnail
          await API.setThumbnail(newCard.id, uploadResult.files[0].path);
        }
        // Refresh storyboard data to get updated thumbnail
        storyboardData = await API.getStoryboard();
      } catch (uploadErr) {
        console.error('Failed to upload dropped files:', uploadErr);
        Toast.error('Shot created but image upload failed');
      }
    }

    closeAddModal();
    renderGrid();
    initSortable();
    Toast.success(`Created "${title}"`);
  } catch (err) {
    console.error('Failed to create shot:', err);
    Toast.error(err.message || 'Failed to create shot');
  } finally {
    Loading.hide();
  }
}

/**
 * Open delete confirmation modal
 */
function openDeleteModal(id, title) {
  deleteTargetId = id;
  deleteShotTitle.textContent = title;
  deleteFolderCheckbox.checked = false;
  deleteModal.classList.add('active');
}

/**
 * Close delete modal
 */
function closeDeleteModal() {
  deleteModal.classList.remove('active');
  deleteTargetId = null;
}

/**
 * Handle delete confirmation
 */
async function handleDelete() {
  if (!deleteTargetId) return;

  const deleteFolder = deleteFolderCheckbox.checked;
  const deletedCard = storyboardData.cards.find(c => c.id === deleteTargetId);

  try {
    Loading.show();
    const response = await API.deleteShot(deleteTargetId, deleteFolder);

    if (response.cards && response.gridConfig) {
      storyboardData.cards = response.cards;
      storyboardData.gridConfig = response.gridConfig;
    } else if (deletedCard) {
      // Older servers may only remove the card; keep the UI behavior compact.
      storyboardData.cards = storyboardData.cards.filter(c => c.id !== deleteTargetId);
      if (!isBenchCard(deletedCard)) {
        closeGridSlot(deletedCard.gridPosition);
      } else {
        normalizeBenchPositions();
      }
    } else {
      storyboardData.cards = storyboardData.cards.filter(c => c.id !== deleteTargetId);
    }

    closeDeleteModal();
    renderGrid();
    initSortable();
    Toast.success('Shot deleted');
  } catch (err) {
    console.error('Failed to delete shot:', err);
    Toast.error('Failed to delete shot');
  } finally {
    Loading.hide();
  }
}

/**
 * Handle grid configuration changes
 */
async function handleConfigChange() {
  storyboardData.gridConfig.showStatus = statusToggle.checked;
  updateGridStyles();

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

/**
 * Add a slot
 */
async function addSlot() {
  storyboardData.gridConfig.totalSlots++;
  renderGrid();
  initSortable();

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save:', err);
  }
}

/**
 * Remove a slot (only if empty)
 */
async function removeSlot() {
  const totalSlots = storyboardData.gridConfig.totalSlots;
  if (totalSlots <= 1) return;

  // Check if last slot has a card
  const hasCardAtLast = getMainCards().some(c => c.gridPosition === totalSlots);
  if (hasCardAtLast) {
    Toast.error('Cannot remove slot with a card');
    return;
  }

  storyboardData.gridConfig.totalSlots--;
  renderGrid();
  initSortable();

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save:', err);
  }
}

// ============ SHARE MODAL FUNCTIONS ============

/**
 * Open share modal
 */
async function openShareModal() {
  shareNameInput.value = '';
  shareExpirySelect.value = '';
  shareModal.classList.add('active');
  await loadShareList();
}

/**
 * Close share modal
 */
function closeShareModal() {
  shareModal.classList.remove('active');
}

/**
 * Load and render share links
 */
async function loadShareList() {
  try {
    const shares = await API.getShares();
    renderShareList(shares);
  } catch (err) {
    console.error('Failed to load shares:', err);
    shareList.innerHTML = '<div class="share-list__empty">Failed to load share links</div>';
  }
}

/**
 * Render share links list
 */
function renderShareList(shares) {
  if (shares.length === 0) {
    shareList.innerHTML = '<div class="share-list__empty">No share links yet. Create one above.</div>';
    return;
  }

  const baseUrl = window.location.origin;

  shareList.innerHTML = shares.map(share => {
    const createdDate = new Date(share.createdAt).toLocaleDateString();
    const expiryText = share.expiresAt
      ? `Expires: ${new Date(share.expiresAt).toLocaleDateString()}`
      : 'No expiry';

    const fullUrl = `${baseUrl}/share/${share.token}`;

    return `
      <div class="share-item" data-token="${share.token}">
        <div class="share-item__info">
          <div class="share-item__name">${share.name}</div>
          <div class="share-item__meta">Created: ${createdDate} | ${expiryText}</div>
        </div>
        <div class="share-item__url" title="Click to copy">${fullUrl}</div>
        <div class="share-item__actions">
          <button class="share-item__btn" data-action="copy" title="Copy link">Copy</button>
          <button class="share-item__btn share-item__btn--revoke" data-action="revoke" title="Revoke link">Revoke</button>
        </div>
      </div>
    `;
  }).join('');

  // Add event listeners
  shareList.querySelectorAll('.share-item').forEach(item => {
    const token = item.dataset.token;
    const fullUrl = `${baseUrl}/share/${token}`;

    // Copy on URL click
    item.querySelector('.share-item__url').addEventListener('click', () => {
      navigator.clipboard.writeText(fullUrl);
      Toast.success('Link copied!');
    });

    // Copy button
    item.querySelector('[data-action="copy"]').addEventListener('click', () => {
      navigator.clipboard.writeText(fullUrl);
      Toast.success('Link copied!');
    });

    // Revoke button
    item.querySelector('[data-action="revoke"]').addEventListener('click', async () => {
      const confirmed = await Confirm.show('Anyone with this link will lose access.', 'Share Link');
      if (confirmed) {
        try {
          await API.revokeShare(token);
          Toast.success('Link revoked');
          await loadShareList();
        } catch (err) {
          console.error('Failed to revoke:', err);
          Toast.error('Failed to revoke link');
        }
      }
    });
  });
}

/**
 * Create a new share link
 */
async function handleCreateShare() {
  const name = shareNameInput.value.trim() || `Share ${new Date().toLocaleDateString()}`;
  const expiresInDays = shareExpirySelect.value ? parseInt(shareExpirySelect.value) : null;

  try {
    const share = await API.createShare(name, expiresInDays);
    const fullUrl = `${window.location.origin}${share.url}`;

    // Copy to clipboard
    await navigator.clipboard.writeText(fullUrl);
    Toast.success('Link created and copied!');

    shareNameInput.value = '';
    shareExpirySelect.value = '';
    await loadShareList();
  } catch (err) {
    console.error('Failed to create share:', err);
    Toast.error('Failed to create share link');
  }
}

// ============ SNAPSHOT MODAL FUNCTIONS ============

/**
 * Open snapshots modal
 */
async function openSnapshotsModal() {
  snapshotNameInput.value = '';
  snapshotsModal.classList.add('active');
  await loadSnapshotList();
}

/**
 * Close snapshots modal
 */
function closeSnapshotsModal() {
  snapshotsModal.classList.remove('active');
}

/**
 * Load and render snapshots
 */
async function loadSnapshotList() {
  try {
    const snapshots = await API.getSnapshots();
    renderSnapshotList(snapshots);
  } catch (err) {
    console.error('Failed to load snapshots:', err);
    snapshotList.innerHTML = '<div class="snapshot-list__empty">Failed to load snapshots</div>';
  }
}

/**
 * Render snapshots list
 */
function renderSnapshotList(snapshots) {
  if (snapshots.length === 0) {
    snapshotList.innerHTML = '<div class="snapshot-list__empty">No snapshots yet. Create one above.</div>';
    return;
  }

  snapshotList.innerHTML = snapshots.map(snapshot => {
    const createdDate = new Date(snapshot.createdAt).toLocaleString();
    const cardCount = snapshot.cardCount || 0;

    return `
      <div class="snapshot-item" data-id="${snapshot.id}">
        <div class="snapshot-item__info">
          <div class="snapshot-item__name">${snapshot.name}</div>
          <div class="snapshot-item__meta">${createdDate} • ${cardCount} shots</div>
        </div>
        <div class="snapshot-item__actions">
          <button class="snapshot-item__btn snapshot-item__btn--restore" data-action="restore" title="Restore this snapshot">Restore</button>
          <button class="snapshot-item__btn snapshot-item__btn--delete" data-action="delete" title="Delete this snapshot">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  // Add event listeners
  snapshotList.querySelectorAll('.snapshot-item').forEach(item => {
    const id = item.dataset.id;

    // Restore button
    item.querySelector('[data-action="restore"]').addEventListener('click', async (e) => {
      e.preventDefault();
      console.log(`[UI] Restoration requested for snapshot: ${id}`);
      const confirmed = await Confirm.show('Current storyboard will be replaced with this snapshot.', 'Snapshot');
      if (confirmed) {
        try {
          Loading.show();
          await API.restoreSnapshot(id);
          console.log(`[UI] Restoration successful, reloading storyboard...`);
          storyboardData = await API.getStoryboard();
          applyGridConfig();
          renderGrid();
          initSortable();
          closeSnapshotsModal();
          Toast.success('Snapshot restored');
        } catch (err) {
          console.error('[UI] Failed to restore:', err);
          Toast.error('Failed to restore snapshot: ' + err.message);
        } finally {
          Loading.hide();
        }
      }
    });

    // Delete button
    item.querySelector('[data-action="delete"]').addEventListener('click', async (e) => {
      e.preventDefault();
      console.log(`[UI] Deletion requested for snapshot: ${id}`);
      const confirmed = await Confirm.show('This snapshot will be permanently deleted.', 'Snapshot');
      if (confirmed) {
        try {
          await API.deleteSnapshot(id);
          console.log(`[UI] Deletion successful`);
          Toast.success('Snapshot deleted');
          await loadSnapshotList();
        } catch (err) {
          console.error('[UI] Failed to delete:', err);
          Toast.error('Failed to delete snapshot: ' + err.message);
        }
      }
    });
  });
}

/**
 * Create a new snapshot
 */
async function handleCreateSnapshot() {
  const name = snapshotNameInput.value.trim() || `Snapshot ${new Date().toLocaleDateString()}`;

  try {
    Loading.show();
    await API.createSnapshot(name);
    snapshotNameInput.value = '';
    await loadSnapshotList();
    Toast.success('Snapshot created');
  } catch (err) {
    console.error('Failed to create snapshot:', err);
    Toast.error('Failed to create snapshot');
  } finally {
    Loading.hide();
  }
}

function exportEditManifest() {
  window.location.href = '/api/export/edit-manifest.csv';
}

async function migrateLegacyMediaToAssets() {
  try {
    Loading.show();
    const dryRun = await API.migrateAssetPool(true);
    Loading.hide();

    if (dryRun.assetsCreated === 0 && dryRun.existingAssetsLinked === 0) {
      Toast.success('No legacy media needs migration');
      return;
    }

    const confirmed = await Confirm.show(
      `This will copy ${dryRun.assetsCreated} legacy media files into the asset pool and link ${dryRun.existingAssetsLinked} existing migrated assets. Original files will stay in place.`,
      'Migrate Legacy Media'
    );

    if (!confirmed) return;

    Loading.show();
    const result = await API.migrateAssetPool(false);
    const backupText = result.backup?.relativePath ? ` Backup: ${result.backup.relativePath}` : '';
    Toast.success(`Migrated ${result.assetsCreated} files.${backupText}`);
  } catch (err) {
    console.error('Failed to migrate legacy media:', err);
    Toast.error(err.message || 'Migration failed');
  } finally {
    Loading.hide();
  }
}

// ============ SETTINGS MODAL ============

/**
 * Open settings modal
 */
function getPreferredAgentAddress(agentAccess) {
  const addresses = agentAccess?.lanAddresses || [];
  const preferred = addresses.find(item => item.address.startsWith('192.168.')) ||
    addresses.find(item => item.address.startsWith('10.')) ||
    addresses.find(item => /^172\.(1[6-9]|2\d|3[0-1])\./.test(item.address)) ||
    addresses[0];

  return preferred?.address || 'localhost';
}

function getAgentAccessUrl(agentAccess = agentAccessState) {
  if (!agentAccess?.enabled) {
    return '';
  }
  return `http://${getPreferredAgentAddress(agentAccess)}:${agentAccess.port || 3765}`;
}

function formatAgentDate(value) {
  if (!value) {
    return 'never';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'unknown';
  }
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function copyTextToClipboard(value, successMessage) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    Toast.success(successMessage);
  } catch (err) {
    console.error('Failed to copy:', err);
    Toast.error('Could not copy to clipboard');
  }
}

function clearAgentTokenReveal() {
  if (agentTokenValue) agentTokenValue.textContent = '';
  if (agentTokenReveal) agentTokenReveal.style.display = 'none';
}

function showAgentTokenReveal(token) {
  if (agentTokenValue) agentTokenValue.textContent = token || '';
  if (agentTokenReveal) agentTokenReveal.style.display = token ? '' : 'none';
}

function renderAgentList(agents = []) {
  if (!agentList) return;

  agentList.innerHTML = '';
  const visibleAgents = agents
    .filter(agent => !agent.revokedAt)
    .sort((a, b) => {
      const aCreated = Date.parse(a.createdAt) || 0;
      const bCreated = Date.parse(b.createdAt) || 0;
      return bCreated - aCreated;
    });

  if (!visibleAgents.length) {
    const empty = document.createElement('p');
    empty.className = 'settings-hint';
    empty.textContent = 'No agents are paired yet.';
    agentList.appendChild(empty);
    return;
  }

  visibleAgents.forEach(agent => {
    const item = document.createElement('div');
    item.className = 'agent-item';

    const info = document.createElement('div');
    const header = document.createElement('div');
    header.className = 'agent-item__header';

    const name = document.createElement('div');
    name.className = 'agent-item__name';
    name.textContent = agent.name || agent.type || 'Agent';

    const type = document.createElement('span');
    type.className = 'agent-item__type';
    type.textContent = agent.type || 'Agent';

    const meta = document.createElement('div');
    meta.className = 'agent-item__meta';
    meta.textContent = `Created ${formatAgentDate(agent.createdAt)} · Last used ${formatAgentDate(agent.lastUsedAt)}`;

    header.appendChild(name);
    header.appendChild(type);
    info.appendChild(header);
    info.appendChild(meta);
    item.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'agent-item__actions';

    const rotateBtn = document.createElement('button');
    rotateBtn.type = 'button';
    rotateBtn.className = 'settings-icon-btn';
    rotateBtn.title = 'Rotate token';
    rotateBtn.innerHTML = '<i data-lucide="refresh-cw"></i>';
    rotateBtn.addEventListener('click', () => rotateAgentToken(agent.id));
    actions.appendChild(rotateBtn);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'settings-icon-btn';
    removeBtn.title = 'Remove agent';
    removeBtn.innerHTML = '<i data-lucide="trash-2"></i>';
    removeBtn.addEventListener('click', () => revokeAgentToken(agent.id));
    actions.appendChild(removeBtn);

    item.appendChild(actions);
    agentList.appendChild(item);
  });

  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

function renderAgentAccess() {
  const isElectron = Boolean(window.electronAPI?.isElectron && window.electronAPI?.getAgentAccess);
  if (agentAccessUnavailable) agentAccessUnavailable.style.display = isElectron ? 'none' : '';
  if (agentAccessPanel) agentAccessPanel.style.display = isElectron ? '' : 'none';
  if (!isElectron || !agentAccessState) return;

  if (agentAccessToggle) {
    agentAccessToggle.checked = Boolean(agentAccessState.enabled);
  }

  const url = getAgentAccessUrl();
  if (agentAccessUrl) {
    agentAccessUrl.textContent = url || 'Disabled';
    agentAccessUrl.title = url || '';
  }

  if (agentAccessStatus) {
    agentAccessStatus.textContent = agentAccessState.enabled
      ? 'Agent access is available on trusted local networks.'
      : 'Agent access is local-only until enabled.';
  }

  const pairing = agentAccessState.pairing;
  const hasVisibleCode = Boolean(activePairingCode);
  if (agentPairingCard) {
    agentPairingCard.style.display = pairing || hasVisibleCode ? '' : 'none';
  }
  if (agentPairingCode) {
    agentPairingCode.textContent = activePairingCode || 'Active';
  }
  if (agentPairingExpiry) {
    agentPairingExpiry.textContent = pairing?.expiresAt
      ? `Expires ${formatAgentDate(pairing.expiresAt)}`
      : '';
  }
  if (startAgentPairingBtn) {
    startAgentPairingBtn.disabled = !agentAccessState.enabled;
    startAgentPairingBtn.textContent = pairing || hasVisibleCode ? 'New Pairing Code' : 'Connect Agent';
  }
  if (cancelAgentPairingBtn) {
    cancelAgentPairingBtn.style.display = pairing || hasVisibleCode ? '' : 'none';
  }

  renderAgentList(agentAccessState.agents || []);
}

async function loadAgentAccess() {
  if (!window.electronAPI?.getAgentAccess) {
    renderAgentAccess();
    return;
  }

  try {
    const result = await window.electronAPI.getAgentAccess();
    if (!result.success) {
      throw new Error(result.error || 'Failed to load agent access');
    }
    agentAccessState = result.agentAccess;
    if (!agentAccessState.pairing) {
      activePairingCode = null;
    }
    renderAgentAccess();
  } catch (err) {
    console.error('Failed to load agent access:', err);
    Toast.error('Failed to load agent access');
  }
}

async function handleAgentAccessToggle() {
  if (!window.electronAPI?.setAgentAccess || !agentAccessToggle) return;

  try {
    Loading.show();
    const result = await window.electronAPI.setAgentAccess({ enabled: agentAccessToggle.checked });
    if (!result.success) {
      throw new Error(result.error || 'Failed to update agent access');
    }
    agentAccessState = result.agentAccess;
    activePairingCode = null;
    clearAgentTokenReveal();
    renderAgentAccess();
    Toast.success(agentAccessState.enabled ? 'Agent access enabled' : 'Agent access disabled');
  } catch (err) {
    console.error('Failed to update agent access:', err);
    Toast.error(err.message || 'Failed to update agent access');
    await loadAgentAccess();
  } finally {
    Loading.hide();
  }
}

async function startAgentPairing() {
  if (!window.electronAPI?.startAgentPairing) return;

  try {
    const result = await window.electronAPI.startAgentPairing();
    if (!result.success) {
      throw new Error(result.error || 'Failed to start pairing');
    }
    agentAccessState = result.agentAccess;
    agentAccessState.pairing = result.pairing;
    activePairingCode = result.pairing.code;
    clearAgentTokenReveal();
    renderAgentAccess();
    Toast.success('Pairing code created');
  } catch (err) {
    console.error('Failed to start pairing:', err);
    Toast.error(err.message || 'Failed to start pairing');
  }
}

async function cancelAgentPairing() {
  if (!window.electronAPI?.cancelAgentPairing) return;

  try {
    const result = await window.electronAPI.cancelAgentPairing();
    if (!result.success) {
      throw new Error(result.error || 'Failed to cancel pairing');
    }
    agentAccessState = result.agentAccess;
    activePairingCode = null;
    clearAgentTokenReveal();
    renderAgentAccess();
  } catch (err) {
    console.error('Failed to cancel pairing:', err);
    Toast.error('Failed to cancel pairing');
  }
}

async function revokeAgentToken(id) {
  if (!window.electronAPI?.revokeAgentToken) return;

  try {
    const result = await window.electronAPI.revokeAgentToken({ id });
    if (!result.success) {
      throw new Error(result.error || 'Failed to revoke agent');
    }
    agentAccessState = result.agentAccess;
    clearAgentTokenReveal();
    renderAgentAccess();
    Toast.success('Agent removed');
  } catch (err) {
    console.error('Failed to remove agent:', err);
    Toast.error(err.message || 'Failed to remove agent');
  }
}

async function rotateAgentToken(id) {
  if (!window.electronAPI?.rotateAgentToken) return;

  try {
    const result = await window.electronAPI.rotateAgentToken({ id });
    if (!result.success) {
      throw new Error(result.error || 'Failed to rotate token');
    }
    agentAccessState = result.agentAccess;
    showAgentTokenReveal(result.token);
    renderAgentAccess();
    Toast.success('Token rotated');
  } catch (err) {
    console.error('Failed to rotate token:', err);
    Toast.error(err.message || 'Failed to rotate token');
  }
}

function openSettingsModal() {
  settingsModal.classList.add('active');
  // Sync current values
  if (columnsSlider && columnsInput) {
    const cols = storyboardData?.gridConfig?.columns || 10;
    columnsSlider.value = cols;
    columnsInput.value = cols;
  }
  if (statusToggle) {
    statusToggle.checked = storyboardData?.gridConfig?.showStatus !== false;
  }
  if (titleToggle) {
    titleToggle.checked = storyboardData?.gridConfig?.showTitle !== false;
  }
  if (videoLabelToggle) {
    videoLabelToggle.checked = storyboardData?.gridConfig?.showVideoLabels !== false;
  }
  // Reinitialize Lucide icons in the modal
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
  loadAgentAccess();
}

/**
 * Close settings modal
 */
function closeSettingsModal() {
  settingsModal.classList.remove('active');
  clearAgentTokenReveal();
}

/**
 * Switch settings tabs
 */
function switchSettingsTab(tabName) {
  // Update sidebar items
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.classList.toggle('settings-sidebar__item--active', btn.dataset.settingsTab === tabName);
  });
  // Show/hide tabs
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.style.display = tab.id === `settings-tab-${tabName}` ? 'block' : 'none';
  });
}

/**
 * Handle columns change from slider/input
 */
async function handleColumnsChange(value, sourceElement = null) {
  const cols = parseInt(value) || 10;
  storyboardData.gridConfig.columns = cols;
  
  // Sync all inputs (skip source to prevent fighting)
  if (headerSlider && headerSlider !== sourceElement) headerSlider.value = 13 - cols;
  if (columnsSlider && columnsSlider !== sourceElement) columnsSlider.value = cols;
  if (columnsInput && columnsInput !== sourceElement) columnsInput.value = cols;

  updateGridStyles();
  
  // Debounced save (skip in share mode - local only)
  if (!shareMode) {
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(async () => {
      try {
        await API.saveStoryboard(storyboardData);
      } catch (err) {
        console.error('Failed to save config:', err);
      }
    }, 500);
  }
}

/**
 * Handle title visibility toggle
 */
async function handleTitleChange() {
  storyboardData.gridConfig.showTitle = titleToggle.checked;
  [grid, benchGrid].filter(Boolean).forEach(targetGrid => {
    targetGrid.classList.toggle('hide-titles', !titleToggle.checked);
  });
  
  // Skip save in share mode - local only
  if (shareMode) return;
  
  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

/**
 * Handle video indicator visibility toggle
 */
async function handleVideoIndicatorChange() {
  storyboardData.gridConfig.showVideoLabels = videoLabelToggle.checked;
  [grid, benchGrid].filter(Boolean).forEach(targetGrid => {
    targetGrid.classList.toggle('hide-video-labels', !videoLabelToggle.checked);
  });

  // Skip save in share mode - local only
  if (shareMode) return;

  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

/**
 * Handle visibility toggle changes
 */
async function handleVisibilityChange(key, value) {
  storyboardData.gridConfig[key] = value;
  updateGridStyles();
  
  // Skip save in share mode - local only
  if (shareMode) return;
  
  try {
    await API.saveStoryboard(storyboardData);
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

/**
 * Bind event listeners
 */
function bindEvents() {
  // ========== ADMIN-ONLY BINDINGS (skip in share mode) ==========
  if (!shareMode) {
    // Project switching
    // projectSelect.addEventListener('change', (e) => switchProject(e.target.value)); // Removed in favor of list
    newProjectBtn.addEventListener('click', openNewProjectModal);
    cancelProjectBtn.addEventListener('click', closeNewProjectModal);
    newProjectForm.addEventListener('submit', handleNewProject);
    emptyCanvasBtn.addEventListener('click', () => handleNewProject(null, true));
    if (chooseProjectsFolderBtn) chooseProjectsFolderBtn.addEventListener('click', chooseProjectsFolder);

    // New Project Slider Sync
    if (newProjectShotsSlider && newProjectShotsInput) {
      newProjectShotsSlider.addEventListener('input', () => {
        newProjectShotsInput.value = newProjectShotsSlider.value;
      });
      newProjectShotsInput.addEventListener('input', () => {
        let val = parseInt(newProjectShotsInput.value) || 0;
        // Allow input up to 500, but slider caps visual at 99
        val = Math.max(0, Math.min(500, val));
        // Update slider only if within range, or cap at max
        newProjectShotsSlider.value = Math.min(val, 99);
      });
    }

    // Delete Project Modal
    if (confirmDeleteProjectBtn) confirmDeleteProjectBtn.addEventListener('click', handleDeleteProject);
    if (cancelDeleteProjectBtn) cancelDeleteProjectBtn.addEventListener('click', closeDeleteProjectModal);

    // Rename Project Modal
    if (renameProjectForm) renameProjectForm.addEventListener('submit', handleRenameProject);
    if (cancelRenameProjectBtn) cancelRenameProjectBtn.addEventListener('click', closeRenameProjectModal);

    // Add shot modal
    cancelAddBtn.addEventListener('click', closeAddModal);
    addShotForm.addEventListener('submit', handleAddShot);

    // Delete Shot
    cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    confirmDeleteBtn.addEventListener('click', handleDelete);

    // Share modal (admin only - viewers shouldn't create shares)
    shareBtn.addEventListener('click', openShareModal);
    closeShareBtn.addEventListener('click', closeShareModal);
    createShareBtn.addEventListener('click', handleCreateShare);

    // Snapshot modal (admin only)
    snapshotsBtn.addEventListener('click', openSnapshotsModal);
    if (exportManifestBtn) exportManifestBtn.addEventListener('click', exportEditManifest);
    if (migrateAssetsBtn) migrateAssetsBtn.addEventListener('click', migrateLegacyMediaToAssets);
    closeSnapshotsBtn.addEventListener('click', closeSnapshotsModal);
    createSnapshotBtn.addEventListener('click', handleCreateSnapshot);
  }

  // ========== READ-ONLY COMPATIBLE BINDINGS (always bind) ==========
  
  // Settings modal (view-only settings in share mode)
  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);
  
  // Settings tabs
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchSettingsTab(btn.dataset.settingsTab);
      if (btn.dataset.settingsTab === 'agents') {
        loadAgentAccess();
      }
    });
  });

  if (agentAccessToggle) {
    agentAccessToggle.addEventListener('change', handleAgentAccessToggle);
  }
  if (copyAgentUrlBtn) {
    copyAgentUrlBtn.addEventListener('click', () => copyTextToClipboard(getAgentAccessUrl(), 'Agent URL copied'));
  }
  if (startAgentPairingBtn) {
    startAgentPairingBtn.addEventListener('click', startAgentPairing);
  }
  if (cancelAgentPairingBtn) {
    cancelAgentPairingBtn.addEventListener('click', cancelAgentPairing);
  }
  if (copyAgentTokenBtn && agentTokenValue) {
    copyAgentTokenBtn.addEventListener('click', () => copyTextToClipboard(agentTokenValue.textContent, 'Agent token copied'));
  }
  if (dismissAgentTokenBtn) {
    dismissAgentTokenBtn.addEventListener('click', clearAgentTokenReveal);
  }

  // Columns slider/input/header sync
  if (headerSlider) headerSlider.step = 1;
  if (columnsSlider) columnsSlider.step = 1;
  if (columnsInput) columnsInput.step = 1;

  if (headerSlider) {
    headerSlider.addEventListener('input', () => {
      handleColumnsChange(13 - parseInt(headerSlider.value), headerSlider);
    });
  }

  if (columnsSlider && columnsInput) {
    columnsSlider.addEventListener('input', () => {
      handleColumnsChange(columnsSlider.value, columnsSlider);
    });
    columnsInput.addEventListener('change', () => {
      const val = Math.max(1, Math.min(12, parseInt(columnsInput.value) || 10));
      handleColumnsChange(val, columnsInput);
    });
  }

  // Status toggle
  if (statusToggle) {
    statusToggle.addEventListener('change', handleConfigChange);
  }

  // Title visibility toggle
  if (titleToggle) {
    titleToggle.addEventListener('change', handleTitleChange);
  }

  // Video indicator visibility toggle
  if (videoLabelToggle) {
    videoLabelToggle.addEventListener('change', handleVideoIndicatorChange);
  }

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

  // Close modals on backdrop click (only bind for modals that exist in share mode)
  addShotModal.addEventListener('click', (e) => {
    if (e.target === addShotModal) closeAddModal();
  });
  deleteModal.addEventListener('click', (e) => {
    if (e.target === deleteModal) closeDeleteModal();
  });
  newProjectModal.addEventListener('click', (e) => {
    if (e.target === newProjectModal) closeNewProjectModal();
  });
  if (renameProjectModal) {
    renameProjectModal.addEventListener('click', (e) => {
      if (e.target === renameProjectModal) closeRenameProjectModal();
    });
  }
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShareModal();
  });
  snapshotsModal.addEventListener('click', (e) => {
    if (e.target === snapshotsModal) closeSnapshotsModal();
  });
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Toggle ctrl-held class for cursor feedback
    if (e.key === 'Control') {
      document.body.classList.add('ctrl-held');
    }
    // Ctrl+, or Cmd+, to open settings
    if ((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      openSettingsModal();
    }
    if (e.key === 'Escape') {
      closeAddModal();
      closeDeleteModal();
      closeNewProjectModal();
      closeRenameProjectModal();
      closeShareModal();
      closeSnapshotsModal();
      closeSettingsModal();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Control') {
      document.body.classList.remove('ctrl-held');
    }
  });

  // Also remove ctrl-held when window loses focus
  window.addEventListener('blur', () => {
    document.body.classList.remove('ctrl-held');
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

  // Continue with existing page initialization
  init();
});
