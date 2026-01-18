/**
 * Characters Page Logic
 */

// State
let charactersData = null;
let projectData = null;
let deleteTargetId = null;
let sortableInstance = null;
let shareMode = null; // null = admin mode, object = read-only share info

// DOM Elements
const entityGrid = document.getElementById('entity-grid');
const addModal = document.getElementById('add-modal');
const addForm = document.getElementById('add-form');
const nameInput = document.getElementById('name-input');
const cancelAddBtn = document.getElementById('cancel-add-btn');
const deleteModal = document.getElementById('delete-modal');
const deleteItemName = document.getElementById('delete-item-name');
const deleteFolderCheckbox = document.getElementById('delete-folder-checkbox');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
const projectSelect = document.getElementById('project-select');
const projectTitle = document.getElementById('project-title');
const newProjectBtn = document.getElementById('new-project-btn');
const newProjectModal = document.getElementById('new-project-modal');
const newProjectForm = document.getElementById('new-project-form');
const projectNameInput = document.getElementById('project-name-input');
const cancelProjectBtn = document.getElementById('cancel-project-btn');

// Settings elements
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const columnsSlider = document.getElementById('characters-columns-slider');
const columnsInput = document.getElementById('characters-columns-input');
const titleToggle = document.getElementById('characters-title-toggle');
const headerSlider = document.getElementById('header-columns-slider');

// Grid config
let gridColumns = 5;

/**
 * Add read-only banner for share views
 */
function addReadOnlyBanner() {
  const banner = document.createElement('div');
  banner.className = 'read-only-banner';
  banner.innerHTML = `
    <span>👁️ Read-only view</span>
    <span class="read-only-share-name">${shareMode.shareName}</span>
  `;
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
 * Initialize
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
      document.title = `${shareMode.project} - Characters (View Only)`;

      charactersData = await API.getSharedCharacters(shareMode.token);
      renderGrid();
    } else {
      // Admin mode
      await loadProjects();
      await loadCharacters();
    }

    bindEvents();
  } catch (err) {
    console.error('Failed to initialize:', err);
    Toast.error('Failed to load characters');
  } finally {
    Loading.hide();
  }
}

/**
 * Load projects
 */
async function loadProjects() {
  projectData = await API.getProjects();

  projectSelect.innerHTML = projectData.projects.map(p =>
    `<option value="${p}" ${p === projectData.active ? 'selected' : ''}>${p}</option>`
  ).join('');

  projectTitle.textContent = projectData.active;
}

/**
 * Load characters
 */
async function loadCharacters() {
  charactersData = await API.getCharacters();
  renderGrid();
  initSortable();
}

/**
 * Render grid with empty "+" card at end
 */
function renderGrid() {
  let html = '';

  if (charactersData.items && charactersData.items.length > 0) {
    html = charactersData.items.map(item => `
      <div class="card entity-card" data-id="${item.id}">
        <div class="card__image-area" data-action="open">
          ${item.thumbnailPath
        ? `<img class="card__thumbnail" src="/${item.thumbnailPath}" alt="${item.name}" loading="lazy">`
        : `<div class="card__empty-content"><span style="font-size: 2rem; opacity: 0.3;">👤</span></div>`
      }
          ${!shareMode ? `
          <div class="card__actions">
            <button class="card__action-btn card__action-btn--delete" data-action="delete" title="Delete">✕</button>
          </div>
          ` : ''}
        </div>
        <div class="card__caption">
          <span class="card__title">${item.name}</span>
        </div>
      </div>
    `).join('');
  }

  // Add the empty "+" card at the end (only in admin mode)
  if (!shareMode) {
    html += `
      <div class="card card--empty card--add-new" data-action="add-new" title="Add a new character">
        <div class="card__empty-content">
          <span class="card__empty-plus" style="font-size: 3rem;">+</span>
        </div>
      </div>
    `;
  }

  entityGrid.innerHTML = html;

  // Attach drag handlers after rendering (only in admin mode)
  if (!shareMode) {
    document.querySelectorAll('.entity-card').forEach(card => {
      API.setDragDropHandlers(card, card.dataset.id, 'characters', async () => {
        await loadCharacters();
      });
    });
  }
}

/**
 * Initialize Sortable.js for drag-and-drop reordering
 */
function initSortable() {
  if (sortableInstance) {
    sortableInstance.destroy();
  }

  sortableInstance = new Sortable(entityGrid, {
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.card--add-new',
    onEnd: handleDragEnd
  });
}

/**
 * Handle drag end - save new order
 */
async function handleDragEnd(evt) {
  const cards = Array.from(entityGrid.querySelectorAll('.entity-card'));
  const newOrder = cards.map(card => card.dataset.id);

  try {
    await API.reorderCharacters(newOrder);
    const itemMap = new Map(charactersData.items.map(item => [item.id, item]));
    charactersData.items = newOrder.map(id => itemMap.get(id)).filter(item => item);
    Toast.success('Order updated');
  } catch (err) {
    console.error('Failed to save order:', err);
    Toast.error('Failed to save order');
  }
}

/**
 * Start inline name editing
 */
function startInlineEdit(id, cardEl) {
  const item = charactersData.items.find(i => i.id === id);
  if (!item) return;

  const titleEl = cardEl.querySelector('.card__title');
  const currentTitle = item.name;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'card__title-input';
  input.value = currentTitle;
  input.style.width = '100%';
  input.style.boxSizing = 'border-box';

  titleEl.style.display = 'none';
  titleEl.parentNode.insertBefore(input, titleEl.nextSibling);
  input.focus();
  input.select();

  const saveEdit = async () => {
    const newTitle = input.value.trim();
    
    if (newTitle && newTitle !== currentTitle) {
      try {
        await API.updateCharacter(id, { name: newTitle });
        item.name = newTitle;
        titleEl.textContent = newTitle;
        Toast.success('Name updated');
      } catch (err) {
        console.error('Failed to update name:', err);
        Toast.error('Failed to update name');
      }
    }
    
    if (input.parentNode) {
      input.remove();
    }
    titleEl.style.display = '';
  };

  input.addEventListener('blur', saveEdit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.blur();
    } else if (e.key === 'Escape') {
      input.remove();
      titleEl.style.display = '';
    }
  });
  
  input.addEventListener('click', (e) => e.stopPropagation());
}

/**
 * Create character
 */
async function createCharacter(name) {
  try {
    Loading.show();
    await API.createCharacter(name);
    await loadCharacters();
    Toast.success(`Created "${name}"`);
  } catch (err) {
    console.error('Failed to create character:', err);
    Toast.error(err.message || 'Failed to create character');
  } finally {
    Loading.hide();
  }
}

/**
 * Delete character
 */
async function deleteCharacter(id, deleteFolder) {
  try {
    Loading.show();
    await API.deleteCharacter(id, deleteFolder);
    await loadCharacters();
    Toast.success('Character deleted');
  } catch (err) {
    console.error('Failed to delete character:', err);
    Toast.error(err.message || 'Failed to delete character');
  } finally {
    Loading.hide();
  }
}

/**
 * Switch project
 */
async function switchProject(name) {
  try {
    Loading.show();
    await API.switchProject(name);

    // Persist to localStorage for detail pages
    localStorage.setItem('activeStoryboardProject', name);

    projectTitle.textContent = name;
    await loadCharacters();
  } catch (err) {
    console.error('Failed to switch project:', err);
    Toast.error('Failed to switch project');
  } finally {
    Loading.hide();
  }
}

/**
 * Create project
 */
async function createProject(name) {
  try {
    Loading.show();
    await API.createProject(name);
    await loadProjects();
    await switchProject(name);
    Toast.success(`Created project "${name}"`);
  } catch (err) {
    console.error('Failed to create project:', err);
    Toast.error(err.message || 'Failed to create project');
  } finally {
    Loading.hide();
  }
}

/**
 * Open add modal
 */
function openAddModal() {
  nameInput.value = '';
  addModal.classList.add('active');
  nameInput.focus();
}

// ============ SETTINGS MODAL ============

function openSettingsModal() {
  settingsModal.classList.add('active');
  if (columnsSlider) columnsSlider.value = gridColumns;
  if (columnsInput) columnsInput.value = gridColumns;
  if (titleToggle) titleToggle.checked = !entityGrid.classList.contains('hide-titles');
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

function closeSettingsModal() {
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

function handleColumnsChange(value, sourceElement = null) {
  const cols = Math.max(1, Math.min(12, parseInt(value) || 5));
  gridColumns = cols;
  entityGrid.style.setProperty('--grid-columns', cols);

  if (headerSlider && headerSlider !== sourceElement) headerSlider.value = 13 - cols;
  if (columnsSlider && columnsSlider !== sourceElement) columnsSlider.value = cols;
  if (columnsInput && columnsInput !== sourceElement) columnsInput.value = cols;
}

function handleTitleChange() {
  const showTitle = titleToggle.checked;
  entityGrid.classList.toggle('hide-titles', !showTitle);
}

/**
 * Bind events
 */
function bindEvents() {
  // Add form
  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name) return;

    addModal.classList.remove('active');
    await createCharacter(name);
  });

  cancelAddBtn.addEventListener('click', () => {
    addModal.classList.remove('active');
  });

  // Grid clicks
  entityGrid.addEventListener('click', (e) => {
    const addNewCard = e.target.closest('.card--add-new');
    if (addNewCard) {
      openAddModal();
      return;
    }

    const card = e.target.closest('.entity-card');
    if (!card) return;

    const action = e.target.closest('[data-action]')?.dataset.action;
    const id = card.dataset.id;

    if (action === 'delete') {
      const item = charactersData.items.find(c => c.id === id);
      if (item) {
        deleteTargetId = id;
        deleteItemName.textContent = item.name;
        deleteFolderCheckbox.checked = false;
        deleteModal.classList.add('active');
      }
    } else if (action === 'open' || !action) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        startInlineEdit(id, card);
        return;
      }
      window.location.href = `character-detail.html?id=${id}`;
    }
  });

  // Delete modal
  cancelDeleteBtn.addEventListener('click', () => {
    deleteModal.classList.remove('active');
    deleteTargetId = null;
  });

  confirmDeleteBtn.addEventListener('click', async () => {
    if (deleteTargetId) {
      deleteModal.classList.remove('active');
      await deleteCharacter(deleteTargetId, deleteFolderCheckbox.checked);
      deleteTargetId = null;
    }
  });

  // Settings modal
  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);

  // Settings tabs
  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
  });

  // Project selector (in settings)
  projectSelect.addEventListener('change', async (e) => {
    if (e.target.value) {
      await switchProject(e.target.value);
    }
  });

  // New project (in settings)
  newProjectBtn.addEventListener('click', () => {
    projectNameInput.value = '';
    newProjectModal.classList.add('active');
    projectNameInput.focus();
  });

  newProjectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = projectNameInput.value.trim();
    if (!name) return;

    newProjectModal.classList.remove('active');
    await createProject(name);
  });

  cancelProjectBtn.addEventListener('click', () => {
    newProjectModal.classList.remove('active');
  });

  // Columns slider/input/header sync
  if (headerSlider) {
    headerSlider.step = 1;
    headerSlider.value = 13 - gridColumns; // Init value
    headerSlider.addEventListener('input', () => {
      handleColumnsChange(13 - parseInt(headerSlider.value), headerSlider);
    });
  }

  if (columnsSlider && columnsInput) {
    columnsSlider.step = 1;
    columnsInput.step = 1;
    
    columnsSlider.addEventListener('input', () => {
      handleColumnsChange(columnsSlider.value, columnsSlider);
    });
    columnsInput.addEventListener('change', () => {
      const val = Math.max(1, Math.min(12, parseInt(columnsInput.value) || 5));
      handleColumnsChange(val, columnsInput);
    });
  }

  // Title toggle
  if (titleToggle) {
    titleToggle.addEventListener('change', handleTitleChange);
  }

  // Close modals on backdrop click
  [addModal, deleteModal, newProjectModal, settingsModal].forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
      }
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Toggle ctrl-held class for cursor feedback (Ctrl+drag to reorder)
    if (e.key === 'Control') {
      document.body.classList.add('ctrl-held');
    }
    // Ctrl+, to open settings
    if ((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      openSettingsModal();
    }
    if (e.key === 'Escape') {
      addModal.classList.remove('active');
      deleteModal.classList.remove('active');
      newProjectModal.classList.remove('active');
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
