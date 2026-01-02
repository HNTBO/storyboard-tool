/**
 * Characters Page Logic
 */

// State
let charactersData = null;
let projectData = null;
let deleteTargetId = null;
let sortableInstance = null;

// DOM Elements
const entityGrid = document.getElementById('entity-grid');
const addItemBtn = document.getElementById('add-item-btn');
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
const columnsSelect = document.getElementById('columns-select');

/**
 * Initialize
 */
async function init() {
  Toast.init();
  Loading.init();

  try {
    Loading.show();
    await loadProjects();
    await loadCharacters();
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
          <div class="card__actions">
            <button class="card__action-btn card__action-btn--delete" data-action="delete" title="Delete">✕</button>
          </div>
        </div>
        <div class="card__caption">
          <span class="card__title">${item.name}</span>
        </div>
      </div>
    `).join('');
  }

  // Add the empty "+" card at the end
  html += `
    <div class="card card--empty card--add-new" data-action="add-new">
      <div class="card__empty-content">
        <span class="card__empty-number" style="font-size: 3rem;">+</span>
      </div>
    </div>
  `;

  entityGrid.innerHTML = html;
}

/**
 * Initialize Sortable.js for drag and drop reordering
 */
function initSortable() {
  if (sortableInstance) {
    sortableInstance.destroy();
  }

  sortableInstance = new Sortable(entityGrid, {
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    filter: '.card--add-new', // Don't drag the add card
    onEnd: handleDragEnd
  });
}

/**
 * Handle drag end - save new order
 */
async function handleDragEnd(evt) {
  // Get new order from DOM (excluding the add-new card)
  const cards = Array.from(entityGrid.querySelectorAll('.entity-card'));
  const newOrder = cards.map(card => card.dataset.id);

  try {
    // Save new order to backend
    await API.reorderCharacters(newOrder);
    
    // Update local data
    const itemMap = new Map(charactersData.items.map(item => [item.id, item]));
    charactersData.items = newOrder.map(id => itemMap.get(id)).filter(item => item);
    
    Toast.success('Order updated');
  } catch (err) {
    console.error('Failed to save order:', err);
    Toast.error('Failed to save order');
    // Revert grid? For now just log error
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

  // Create input element
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'card__title-input';
  input.value = currentTitle;
  
  // Style input to match title
  input.style.width = '100%';
  input.style.boxSizing = 'border-box';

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
        await API.updateCharacter(id, { name: newTitle });
        item.name = newTitle;
        titleEl.textContent = newTitle;
        
        // Check if we need to update folderName in local data? 
        // Ideally we re-fetch, but for UI responsiveness just update title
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

  // Event listeners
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

/**
 * Bind events
 */
function bindEvents() {
  // Add button
  addItemBtn.addEventListener('click', openAddModal);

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
      // Ctrl+Click to rename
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

  // Project selector
  projectSelect.addEventListener('change', async (e) => {
    if (e.target.value) {
      await switchProject(e.target.value);
    }
  });

  // New project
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

  // Columns selector
  columnsSelect.addEventListener('change', (e) => {
    entityGrid.style.setProperty('--grid-columns', e.target.value);
  });

  // Close modals on backdrop click
  [addModal, deleteModal, newProjectModal].forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
      }
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      addModal.classList.remove('active');
      deleteModal.classList.remove('active');
      newProjectModal.classList.remove('active');
    }
  });
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
