/**
 * Grid View Logic for Storyboard Tool
 */

// State
let storyboardData = null;
let sortableInstance = null;
let deleteTargetId = null;
let activeProject = null;
let shareMode = null; // null = admin mode, object = read-only share info

// DOM Elements
const grid = document.getElementById('storyboard-grid');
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
const headerSlider = document.getElementById('header-columns-slider');

// Visibility toggles
const hideAiButtonsToggle = document.getElementById('hide-ai-buttons-toggle');
const hideCharactersToggle = document.getElementById('hide-characters-toggle');
const hideLocationsToggle = document.getElementById('hide-locations-toggle');
const hideObjectsToggle = document.getElementById('hide-objects-toggle');

let saveTimeout = null;

// Status cycle order
const STATUS_CYCLE = ['draft', 'in-progress', 'approved'];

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
  } catch (err) {
    console.error('Failed to load projects:', err);
    Toast.error('Failed to load project list');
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
  if (headerSlider) headerSlider.value = columns;
  if (statusToggle) statusToggle.checked = storyboardData.gridConfig.showStatus !== false;
  if (titleToggle) titleToggle.checked = storyboardData.gridConfig.showTitle !== false;
  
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

  // Status visibility
  if (storyboardData?.gridConfig?.showStatus !== false) {
    grid.classList.remove('hide-status');
  } else {
    grid.classList.add('hide-status');
  }

  // Title visibility
  if (storyboardData?.gridConfig?.showTitle !== false) {
    grid.classList.remove('hide-titles');
  } else {
    grid.classList.add('hide-titles');
  }
  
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
  storyboardData.cards.forEach(card => {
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
}

/**
 * Create a card element
 */
function createCardElement(card, position) {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.id = card.id;
  el.dataset.position = position;
  if (card.folderName) {
    el.dataset.folderName = card.folderName;
  }

  // Determine thumbnail with object-position for reposition
  let thumbnailHtml = '';
  if (card.thumbnailPath) {
    const offsetY = card.thumbnailOffsetY ?? 50; // Default to 50% (centered)
    thumbnailHtml = `<img class="card__thumbnail" src="${getAssetPath(card.thumbnailPath)}" alt="${card.title}" loading="lazy" style="object-position: center ${offsetY}%;">`;
  }

  // Status label
  const statusLabel = card.status.replace('-', ' ');

  // Reposition overlay (only shown when there's a thumbnail, controlled by CSS)
  const repositionOverlay = `
    <div class="card__reposition-overlay">
      <button class="card__reposition-btn" data-action="reposition" title="Adjust thumbnail position">
        ↕ Reposition
      </button>
    </div>
    <span class="card__reposition-hint">Drag to reposition • Click outside to save</span>
  `;

  el.innerHTML = `
    <div class="card__image-area">
      ${thumbnailHtml}
      ${repositionOverlay}
      <span class="card__status card__status--${card.status}" data-action="cycle-status" title="Click to change status">
        ${statusLabel}
      </span>
      <div class="card__actions">
        <button class="card__action-btn card__action-btn--delete" title="Delete shot" data-action="delete">
          ✕
        </button>
      </div>
    </div>
    <div class="card__caption">
      <span class="card__position">${position}</span>
      <span class="card__title">${card.title}</span>
    </div>
  `;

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
  el.querySelector('[data-action="cycle-status"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    await cycleStatus(card.id);
  });

  // Delete button
  el.querySelector('[data-action="delete"]').addEventListener('click', (e) => {
    e.stopPropagation();
    openDeleteModal(card.id, card.title);
  });

  // Reposition button - enter reposition mode
  const repositionBtn = el.querySelector('[data-action="reposition"]');
  if (repositionBtn) {
    repositionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      startRepositionMode(card.id, el);
    });
  }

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
  const hasCard = storyboardData.cards.some(c => c.gridPosition === position);
  if (hasCard) {
    Toast.error('Cannot remove slot with a card');
    return;
  }

  // Shift cards after this position down by 1
  storyboardData.cards.forEach(card => {
    if (card.gridPosition > position) {
      card.gridPosition--;
    }
  });

  storyboardData.gridConfig.totalSlots--;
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
  }

  sortableInstance = new Sortable(grid, {
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.card--add-new, .card--empty',
    onEnd: handleDragEnd
  });
}

/**
 * Handle drag end - update positions
 */
async function handleDragEnd(evt) {
  // Get all card elements in new order
  const cardElements = Array.from(grid.querySelectorAll('.card:not(.card--empty)'));

  // Update positions based on DOM order
  const newPositions = new Map();
  let position = 1;

  // Assign positions based on current grid order
  Array.from(grid.children).forEach((el, index) => {
    const pos = index + 1;
    if (!el.dataset.empty) {
      newPositions.set(el.dataset.id, pos);
    }
  });

  // Update card data
  storyboardData.cards.forEach(card => {
    if (newPositions.has(card.id)) {
      card.gridPosition = newPositions.get(card.id);
    }
  });

  // Save and re-render
  try {
    const response = await API.saveStoryboard(storyboardData);
    // Update local data with renamed folders from server
    if (response.cards) {
      storyboardData.cards = response.cards;
    }
    renderGrid();
    initSortable();
    Toast.success('Order saved');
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

// ============ THUMBNAIL REPOSITIONING ============

let repositioningCardId = null;
let repositionStartY = 0;
let repositionStartOffset = 50;

/**
 * Start reposition mode for a card's thumbnail
 */
function startRepositionMode(cardId, cardEl) {
  if (repositioningCardId) {
    exitRepositionMode();
  }

  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card || !card.thumbnailPath) return;

  repositioningCardId = cardId;
  repositionStartOffset = card.thumbnailOffsetY ?? 50;
  
  cardEl.classList.add('card--repositioning');
  
  const thumbnail = cardEl.querySelector('.card__thumbnail');
  const imageArea = cardEl.querySelector('.card__image-area');
  
  if (!thumbnail || !imageArea) return;

  // Mouse handlers for dragging
  const handleMouseDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    repositionStartY = e.clientY;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e) => {
    const deltaY = e.clientY - repositionStartY;
    const imageHeight = imageArea.offsetHeight;
    
    // Convert pixel delta to percentage (inverted: drag down = show top of image)
    const deltaPercent = (deltaY / imageHeight) * 100;
    let newOffset = repositionStartOffset + deltaPercent;
    
    // Clamp between 0 and 100
    newOffset = Math.max(0, Math.min(100, newOffset));
    
    // Apply live preview
    thumbnail.style.objectPosition = `center ${newOffset}%`;
    
    // Store for saving
    thumbnail.dataset.pendingOffset = newOffset;
  };

  const handleMouseUp = async (e) => {
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    
    const pendingOffset = parseFloat(thumbnail.dataset.pendingOffset);
    if (!isNaN(pendingOffset) && pendingOffset !== repositionStartOffset) {
      await saveThumbnailOffset(cardId, pendingOffset);
    }
  };

  // Attach handlers
  thumbnail.addEventListener('mousedown', handleMouseDown);
  thumbnail._repositionMouseDown = handleMouseDown; // Store reference for cleanup

  // Click outside to exit
  const handleClickOutside = (e) => {
    if (!cardEl.contains(e.target)) {
      exitRepositionMode();
      document.removeEventListener('click', handleClickOutside, true);
    }
  };
  
  // Escape key to cancel
  const handleEscape = (e) => {
    if (e.key === 'Escape') {
      // Reset to original offset
      thumbnail.style.objectPosition = `center ${repositionStartOffset}%`;
      exitRepositionMode();
      document.removeEventListener('keydown', handleEscape);
    }
  };

  // Delay click handler to avoid immediate trigger
  setTimeout(() => {
    document.addEventListener('click', handleClickOutside, true);
  }, 100);
  document.addEventListener('keydown', handleEscape);
  
  // Store cleanup references
  cardEl._repositionCleanup = () => {
    if (thumbnail._repositionMouseDown) {
      thumbnail.removeEventListener('mousedown', thumbnail._repositionMouseDown);
      delete thumbnail._repositionMouseDown;
    }
    document.removeEventListener('click', handleClickOutside, true);
    document.removeEventListener('keydown', handleEscape);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };
}

/**
 * Exit reposition mode
 */
function exitRepositionMode() {
  if (!repositioningCardId) return;
  
  const cardEl = document.querySelector(`.card[data-id="${repositioningCardId}"]`);
  if (cardEl) {
    cardEl.classList.remove('card--repositioning');
    if (cardEl._repositionCleanup) {
      cardEl._repositionCleanup();
      delete cardEl._repositionCleanup;
    }
  }
  
  repositioningCardId = null;
}

/**
 * Save thumbnail offset to server
 */
async function saveThumbnailOffset(cardId, offsetY) {
  const card = storyboardData.cards.find(c => c.id === cardId);
  if (!card) return;

  // Round to 1 decimal place
  const roundedOffset = Math.round(offsetY * 10) / 10;
  card.thumbnailOffsetY = roundedOffset;

  try {
    await API.saveStoryboard(storyboardData);
    Toast.success('Position saved');
  } catch (err) {
    console.error('Failed to save thumbnail position:', err);
    Toast.error('Failed to save position');
  }
  
  exitRepositionMode();
}

/**
 * Open add shot modal
 */
let pendingPosition = null;

function openAddModal(position = null) {
  pendingPosition = position;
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

    // If a specific position was requested (empty slot clicked), use that position directly
    // No shifting needed - the empty slot becomes the new card's position
    if (pendingPosition !== null) {
      newCard.gridPosition = pendingPosition;
    }

    storyboardData.cards.push(newCard);
    const response = await API.saveStoryboard(storyboardData);
    // Update with server-returned data (includes renamed folders)
    if (response.cards) {
      storyboardData.cards = response.cards;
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

  try {
    Loading.show();
    await API.deleteShot(deleteTargetId, deleteFolder);

    // Remove from local data
    storyboardData.cards = storyboardData.cards.filter(c => c.id !== deleteTargetId);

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
  const hasCardAtLast = storyboardData.cards.some(c => c.gridPosition === totalSlots);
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

// ============ SETTINGS MODAL ============

/**
 * Open settings modal
 */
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
  // Reinitialize Lucide icons in the modal
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

/**
 * Close settings modal
 */
function closeSettingsModal() {
  settingsModal.classList.remove('active');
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
  if (headerSlider && headerSlider !== sourceElement) headerSlider.value = cols;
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
  grid.classList.toggle('hide-titles', !titleToggle.checked);
  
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
    closeSnapshotsBtn.addEventListener('click', closeSnapshotsModal);
    createSnapshotBtn.addEventListener('click', handleCreateSnapshot);
  }

  // ========== READ-ONLY COMPATIBLE BINDINGS (always bind) ==========
  
  // Settings modal (view-only settings in share mode)
  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);
  
  // Settings tabs
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
  });

  // Columns slider/input/header sync
  if (headerSlider) headerSlider.step = 1;
  if (columnsSlider) columnsSlider.step = 1;
  if (columnsInput) columnsInput.step = 1;

  if (headerSlider) {
    headerSlider.addEventListener('input', () => {
      handleColumnsChange(headerSlider.value, headerSlider);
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
