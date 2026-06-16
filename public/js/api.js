// @ts-check

/**
 * API Helper Functions for Storyboard Tool
 */

/** @typedef {import("../../src/shared/api-types").ProjectsResponse} ProjectsResponse */
/** @typedef {import("../../src/shared/api-types").CreateProjectResponse} CreateProjectResponse */
/** @typedef {import("../../src/shared/api-types").RenameProjectResponse} RenameProjectResponse */
/** @typedef {import("../../src/shared/api-types").StoryboardResponse} StoryboardResponse */
/** @typedef {import("../../src/shared/api-types").EntityCollectionResponse} EntityCollectionResponse */

const API = {
  // ============ MEDIA UTILITIES ============

  /**
   * Resolve an app media path to a local filesystem path.
   */
  async resolveMediaPath(path) {
    const response = await fetch('/api/media/resolve-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to resolve media path');
    }
    return response.json();
  },

  /**
   * Get metadata for an app media path.
   */
  async getMediaMetadata(path) {
    const response = await fetch('/api/media/metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to load media metadata');
    }
    return response.json();
  },

  /**
   * Copy legacy shot/version media into the stable asset pool.
   */
  async migrateAssetPool(dryRun = false) {
    const response = await fetch('/api/migrate/asset-pool', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to migrate legacy media');
    }
    return response.json();
  },

  // ============ PROJECT ENDPOINTS ============

  /**
   * Get all projects and active project
   * @returns {Promise<ProjectsResponse>}
   */
  async getProjects() {
    const response = await fetch('/api/projects');
    if (!response.ok) {
      throw new Error('Failed to fetch projects');
    }
    return response.json();
  },

  /**
   * Create a new project
   * @param {string} name
   * @param {number} [initialSlots]
   * @returns {Promise<CreateProjectResponse>}
   */
  async createProject(name, initialSlots = 50) {
    const response = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, initialSlots })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create project');
    }
    return response.json();
  },

  /**
   * Switch to a different project
   * @param {string} name
   * @returns {Promise<{ success: boolean, active: string }>}
   */
  async switchProject(name) {
    const response = await fetch('/api/projects/active', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (!response.ok) {
      throw new Error('Failed to switch project');
    }
    return response.json();
  },

  /**
   * Delete a project
   * @param {string} name
   * @returns {Promise<{ success: boolean }>}
   */
  async deleteProject(name) {
    const response = await fetch(`/api/projects/${encodeURIComponent(name)}`, {
      method: 'DELETE'
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete project');
    }
    return response.json();
  },

  /**
   * Rename a project
   * @param {string} oldName
   * @param {string} newName
   * @returns {Promise<RenameProjectResponse>}
   */
  async renameProject(oldName, newName) {
    const response = await fetch(`/api/projects/${encodeURIComponent(oldName)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newName })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to rename project');
    }
    return response.json();
  },

  // ============ STORYBOARD ENDPOINTS ============

  /**
   * Fetch the entire storyboard data
   * @returns {Promise<StoryboardResponse>}
   */
  async getStoryboard() {
    const response = await fetch('/api/storyboard');
    if (!response.ok) {
      throw new Error('Failed to fetch storyboard');
    }
    return response.json();
  },

  /**
   * Save the entire storyboard data
   * @param {StoryboardResponse} data
   * @returns {Promise<{ success: boolean }>}
   */
  async saveStoryboard(data) {
    const response = await fetch('/api/storyboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      throw new Error('Failed to save storyboard');
    }
    return response.json();
  },

  /**
   * Create a new shot
   */
  async createShot(title) {
    const response = await fetch('/api/shots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create shot');
    }
    return response.json();
  },

  /**
   * Get shot details including files
   */
  async getShot(id) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch shot details');
    }
    return response.json();
  },

  /**
   * Update prompts.md for a shot
   */
  async savePrompts(id, content) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/prompts`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!response.ok) {
      throw new Error('Failed to save prompts');
    }
    return response.json();
  },

  /**
   * Update notes.md for a shot
   */
  async saveNotes(id, content) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/notes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!response.ok) {
      throw new Error('Failed to save notes');
    }
    return response.json();
  },

  /**
   * Update shot title (also updates markdown files)
   */
  async updateTitle(id, title) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/title`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    });
    if (!response.ok) {
      throw new Error('Failed to update title');
    }
    return response.json();
  },

  /**
   * Set thumbnail for a shot
   */
  async setThumbnail(id, thumbnailPath) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/thumbnail`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ thumbnailPath })
    });
    if (!response.ok) {
      throw new Error('Failed to set thumbnail');
    }
    return response.json();
  },

  /**
   * Delete a shot
   */
  async deleteShot(id, deleteFolder = false, keepSlot = false) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}?deleteFolder=${deleteFolder}&keepSlot=${keepSlot}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      throw new Error('Failed to delete shot');
    }
    return response.json();
  },

  /**
   * Get thumbnail candidates for a shot
   */
  async getThumbnailCandidates(id) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/thumbnail-candidates`);
    if (!response.ok) {
      throw new Error('Failed to fetch thumbnail candidates');
    }
    return response.json();
  },

  /**
   * Upload files to a shot (images or videos)
   */
  async uploadFiles(id, type, files) {
    const formData = new FormData();
    for (const file of [...files].reverse()) {
      formData.append('files', file);
    }

    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/upload/${type}`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload files');
    }
    return response.json();
  },

  // ============ VERSION ENDPOINTS ============

  /**
   * Create a new version for a shot
   */
  async createVersion(id) {
    const response = await fetch(`/api/shots/${encodeURIComponent(id)}/versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!response.ok) {
      throw new Error('Failed to create version');
    }
    return response.json();
  },

  /**
   * Save prompt to a specific version
   */
  async saveVersionPrompt(id, version, type, content) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/prompt/${type}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
      }
    );
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to save prompt');
    }
    return response.json();
  },

  /**
   * Get prompt from a specific version (returns content and parsed blocks)
   */
  async getVersionPrompt(id, version, type) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/prompt/${type}`
    );
    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error('Failed to get prompt');
    }
    return response.json();
  },

  /**
   * Delete a prompt block
   */
  async deletePromptBlock(id, version, type, blockId) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/prompt/${type}/block/${blockId}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete prompt block');
    }
    return response.json();
  },

  /**
   * Upload files to a specific version
   */
  async uploadVersionFiles(id, version, mediaType, files) {
    const formData = new FormData();
    for (const file of [...files].reverse()) {
      formData.append('files', file);
    }

    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/upload/${mediaType}`,
      {
        method: 'POST',
        body: formData
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload files');
    }
    return response.json();
  },

  /**
   * Delete a version
   */
  async deleteVersion(id, version) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete version');
    }
    return response.json();
  },

  /**
   * Delete a media file
   */
  async deleteMedia(id, version, type, path) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/media/${type}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path })
      }
    );
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete media');
    }
    return response.json();
  },

  /**
   * Reorder media files in a version
   */
  async reorderVersionMedia(id, version, mediaType, filenames) {
    const response = await fetch(
      `/api/shots/${encodeURIComponent(id)}/versions/${version}/reorder/${mediaType}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filenames })
      }
    );
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to reorder media');
    }
    return response.json();
  },

  // ============ SHARE ENDPOINTS ============

  /**
   * Get all share links for current project
   */
  async getShares() {
    const response = await fetch('/api/shares');
    if (!response.ok) {
      throw new Error('Failed to fetch shares');
    }
    return response.json();
  },

  /**
   * Create a new share link
   */
  async createShare(name, expiresInDays = null) {
    const response = await fetch('/api/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, expiresInDays })
    });
    if (!response.ok) {
      throw new Error('Failed to create share link');
    }
    return response.json();
  },

  /**
   * Revoke a share link
   */
  async revokeShare(token) {
    const response = await fetch(`/api/shares/${encodeURIComponent(token)}`, {
      method: 'DELETE'
    });
    if (!response.ok) {
      throw new Error('Failed to revoke share link');
    }
    return response.json();
  },

  /**
   * Check if current page is a share view and get share info
   * Handles both /share/:token and /share/:token/:page patterns
   */
  async checkShareMode() {
    const match = window.location.pathname.match(/^\/share\/([a-f0-9]+)(\/.*)?$/);
    if (!match) return null;

    const token = match[1];
    const page = match[2] ? match[2].replace('/', '') : 'storyboard'; // Default to storyboard
    const response = await fetch(`/api/share/${token}`);
    if (!response.ok) return null;

    return { token, page, ...(await response.json()) };
  },

  /**
   * Get storyboard for a share token
   */
  async getSharedStoryboard(token) {
    const response = await fetch(`/api/share/${token}/storyboard`);
    if (!response.ok) {
      throw new Error('Failed to fetch shared storyboard');
    }
    return response.json();
  },

  /**
   * Get shot details for a share token
   */
  async getSharedShot(token, id) {
    const response = await fetch(`/api/share/${token}/shots/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch shared shot');
    }
    return response.json();
  },

  /**
   * Get characters for a share token
   */
  async getSharedCharacters(token) {
    const response = await fetch(`/api/share/${token}/characters`);
    if (!response.ok) {
      throw new Error('Failed to fetch shared characters');
    }
    return response.json();
  },

  /**
   * Get locations for a share token
   */
  async getSharedLocations(token) {
    const response = await fetch(`/api/share/${token}/locations`);
    if (!response.ok) {
      throw new Error('Failed to fetch shared locations');
    }
    return response.json();
  },

  /**
   * Get objects for a share token
   */
  async getSharedObjects(token) {
    const response = await fetch(`/api/share/${token}/objects`);
    if (!response.ok) {
      throw new Error('Failed to fetch shared objects');
    }
    return response.json();
  },

  // ============ SNAPSHOT ENDPOINTS ============

  /**
   * Get all snapshots for current project
   */
  async getSnapshots() {
    const response = await fetch('/api/snapshots');
    if (!response.ok) {
      throw new Error('Failed to fetch snapshots');
    }
    return response.json();
  },

  /**
   * Create a new snapshot
   */
  async createSnapshot(name, notes = '') {
    const response = await fetch('/api/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, notes })
    });
    if (!response.ok) {
      throw new Error('Failed to create snapshot');
    }
    return response.json();
  },

  /**
   * Get a specific snapshot
   */
  async getSnapshot(id) {
    const response = await fetch(`/api/snapshots/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch snapshot');
    }
    return response.json();
  },

  /**
   * Restore a snapshot
   */
  async restoreSnapshot(id) {
    const response = await fetch(`/api/snapshots/${encodeURIComponent(id)}/restore`, {
      method: 'POST'
    });
    if (!response.ok) {
      throw new Error('Failed to restore snapshot');
    }
    return response.json();
  },

  /**
   * Delete a snapshot
   */
  async deleteSnapshot(id) {
    const response = await fetch(`/api/snapshots/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!response.ok) {
      throw new Error('Failed to delete snapshot');
    }
    return response.json();
  },

  // ============ CHARACTERS ENDPOINTS ============

  /**
   * Get all characters
   * @returns {Promise<EntityCollectionResponse>}
   */
  async getCharacters() {
    const response = await fetch('/api/characters');
    if (!response.ok) {
      throw new Error('Failed to fetch characters');
    }
    return response.json();
  },

  /**
   * Create a new character
   */
  async createCharacter(name) {
    const response = await fetch('/api/characters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create character');
    }
    return response.json();
  },

  /**
   * Get character details
   */
  async getCharacter(id) {
    const response = await fetch(`/api/characters/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch character details');
    }
    return response.json();
  },

  /**
   * Update character (name, thumbnail)
   */
  async updateCharacter(id, data) {
    const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      throw new Error('Failed to update character');
    }
    return response.json();
  },

  /**
   * Delete a character
   */
  async deleteCharacter(id, deleteFolder = false) {
    const response = await fetch(
      `/api/characters/${encodeURIComponent(id)}?deleteFolder=${deleteFolder}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      throw new Error('Failed to delete character');
    }
    return response.json();
  },

  /**
   * Save character description
   */
  async saveCharacterDescription(id, content) {
    const response = await fetch(`/api/characters/${encodeURIComponent(id)}/description`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!response.ok) {
      throw new Error('Failed to save description');
    }
    return response.json();
  },

  /**
   * Upload images to a character
   */
  async uploadCharacterImages(id, files) {
    const formData = new FormData();
    for (const file of [...files].reverse()) {
      formData.append('files', file);
    }

    const response = await fetch(`/api/characters/${encodeURIComponent(id)}/upload/images`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload files');
    }
    return response.json();
  },

  /**
   * Delete an image from a character
   */
  async deleteCharacterImage(id, imagePath) {
    const response = await fetch(`/api/characters/${encodeURIComponent(id)}/images`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagePath })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete image');
    }
    return response.json();
  },

  /**
   * Reorder characters
   */
  async reorderCharacters(ids) {
    const response = await fetch('/api/characters/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if (!response.ok) {
      throw new Error('Failed to reorder characters');
    }
    return response.json();
  },

  /**
   * Reorder images within a character
   */
  async reorderCharacterImages(id, filenames) {
    const response = await fetch(`/api/characters/${encodeURIComponent(id)}/reorder-images`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filenames })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to reorder images');
    }
    return response.json();
  },

  // ============ LOCATIONS ENDPOINTS ============

  /**
   * Get all locations
   * @returns {Promise<EntityCollectionResponse>}
   */
  async getLocations() {
    const response = await fetch('/api/locations');
    if (!response.ok) {
      throw new Error('Failed to fetch locations');
    }
    return response.json();
  },

  /**
   * Create a new location
   */
  async createLocation(name) {
    const response = await fetch('/api/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create location');
    }
    return response.json();
  },

  /**
   * Reorder locations
   */
  async reorderLocations(ids) {
    const response = await fetch('/api/locations/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if (!response.ok) {
      throw new Error('Failed to reorder locations');
    }
    return response.json();
  },

  /**
   * Get location details
   */
  async getLocation(id) {
    const response = await fetch(`/api/locations/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch location details');
    }
    return response.json();
  },

  /**
   * Update location (name, thumbnail)
   */
  async updateLocation(id, data) {
    const response = await fetch(`/api/locations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      throw new Error('Failed to update location');
    }
    return response.json();
  },

  /**
   * Delete a location
   */
  async deleteLocation(id, deleteFolder = false) {
    const response = await fetch(
      `/api/locations/${encodeURIComponent(id)}?deleteFolder=${deleteFolder}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      throw new Error('Failed to delete location');
    }
    return response.json();
  },

  /**
   * Save location description
   */
  async saveLocationDescription(id, content) {
    const response = await fetch(`/api/locations/${encodeURIComponent(id)}/description`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!response.ok) {
      throw new Error('Failed to save description');
    }
    return response.json();
  },

  /**
   * Upload images to a location
   */
  async uploadLocationImages(id, files) {
    const formData = new FormData();
    for (const file of [...files].reverse()) {
      formData.append('files', file);
    }

    const response = await fetch(`/api/locations/${encodeURIComponent(id)}/upload/images`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload files');
    }
    return response.json();
  },

  /**
   * Delete an image from a location
   */
  async deleteLocationImage(id, imagePath) {
    const response = await fetch(`/api/locations/${encodeURIComponent(id)}/images`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagePath })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete image');
    }
    return response.json();
  },

  /**
   * Reorder images within a location
   */
  async reorderLocationImages(id, filenames) {
    const response = await fetch(`/api/locations/${encodeURIComponent(id)}/reorder-images`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filenames })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to reorder images');
    }
    return response.json();
  },

  // ============ OBJECTS API ============

  /**
   * Get all objects
   * @returns {Promise<EntityCollectionResponse>}
   */
  async getObjects() {
    const response = await fetch('/api/objects');
    if (!response.ok) {
      throw new Error('Failed to fetch objects');
    }
    return response.json();
  },

  /**
   * Create a new object
   */
  async createObject(name) {
    const response = await fetch('/api/objects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create object');
    }
    return response.json();
  },

  /**
   * Reorder objects
   */
  async reorderObjects(ids) {
    const response = await fetch('/api/objects/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if (!response.ok) {
      throw new Error('Failed to reorder objects');
    }
    return response.json();
  },

  /**
   * Get object details
   */
  async getObject(id) {
    const response = await fetch(`/api/objects/${encodeURIComponent(id)}`);
    if (!response.ok) {
      throw new Error('Failed to fetch object details');
    }
    return response.json();
  },

  /**
   * Update object (name, thumbnail)
   */
  async updateObject(id, data) {
    const response = await fetch(`/api/objects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      throw new Error('Failed to update object');
    }
    return response.json();
  },

  /**
   * Delete an object
   */
  async deleteObject(id, deleteFolder = false) {
    const response = await fetch(
      `/api/objects/${encodeURIComponent(id)}?deleteFolder=${deleteFolder}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      throw new Error('Failed to delete object');
    }
    return response.json();
  },

  /**
   * Save object description
   */
  async saveObjectDescription(id, content) {
    const response = await fetch(`/api/objects/${encodeURIComponent(id)}/description`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!response.ok) {
      throw new Error('Failed to save description');
    }
    return response.json();
  },

  /**
   * Upload images to an object
   */
  async uploadObjectImages(id, files) {
    const formData = new FormData();
    for (const file of [...files].reverse()) {
      formData.append('files', file);
    }

    const response = await fetch(`/api/objects/${encodeURIComponent(id)}/upload/images`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload files');
    }
    return response.json();
  },

  /**
   * Delete an image from an object
   */
  async deleteObjectImage(id, imagePath) {
    const response = await fetch(`/api/objects/${encodeURIComponent(id)}/images`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagePath })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete image');
    }
    return response.json();
  },

  /**
   * Reorder images within an object
   */
  async reorderObjectImages(id, filenames) {
    const response = await fetch(`/api/objects/${encodeURIComponent(id)}/reorder-images`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filenames })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to reorder images');
    }
    return response.json();
  },

  /**
   * Set drag and drop handlers for a card
   */
  setDragDropHandlers(element, id, type, updateCallback) {
    element.addEventListener('dragover', (e) => {
      e.preventDefault();
      element.classList.add('card--drag-hover');
    });

    element.addEventListener('dragleave', (e) => {
      // Only remove if leaving the main element, not its children
      if (e.relatedTarget && !element.contains(e.relatedTarget)) {
        element.classList.remove('card--drag-hover');
      }
    });

    element.addEventListener('drop', async (e) => {
      e.preventDefault();
      element.classList.remove('card--drag-hover');

      const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
      if (files.length === 0) return;

      try {
        if (typeof Loading !== 'undefined') Loading.show();
        
        // 1. Upload files
        let uploadPromise;
        if (type === 'shots') {
          uploadPromise = API.uploadFiles(id, 'images', files);
        } else if (type === 'characters') {
          uploadPromise = API.uploadCharacterImages(id, files);
        } else if (type === 'locations') {
          uploadPromise = API.uploadLocationImages(id, files);
        } else if (type === 'objects') {
          uploadPromise = API.uploadObjectImages(id, files);
        }

        if (uploadPromise) {
          const result = await uploadPromise;
          
          if (result && result.files && result.files.length > 0) {
            const newThumbnailPath = result.files[0].path;

            // Explicitly set the thumbnail to the newly uploaded image
            if (type === 'shots') {
              await API.setThumbnail(id, newThumbnailPath);
            } else if (type === 'characters') {
              await API.updateCharacter(id, { thumbnailPath: newThumbnailPath });
            } else if (type === 'locations') {
              await API.updateLocation(id, { thumbnailPath: newThumbnailPath });
            } else if (type === 'objects') {
              await API.updateObject(id, { thumbnailPath: newThumbnailPath });
            }
          }
           
          // Refresh the grid
          if (updateCallback) await updateCallback(id);
          Toast.success('Image uploaded and set as thumbnail');
        }

      } catch (err) {
        console.error('Drop upload failed:', err);
        Toast.error('Upload failed');
      } finally {
        if (typeof Loading !== 'undefined') Loading.hide();
      }
    });
  }
};

/**
 * Toast notification helper
 */
const Toast = {
  container: null,

  init() {
    this.container = document.getElementById('toast-container');
  },

  show(message, type = 'info', duration = 3000) {
    if (!this.container) this.init();

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.textContent = message;

    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(message) {
    this.show(message, 'success');
  },

  error(message) {
    this.show(message, 'error');
  }
};

/**
 * Loading overlay helper
 */
const Loading = {
  element: null,
  messageElement: null,

  init() {
    this.element = document.getElementById('loading');
    this.messageElement = this.element?.querySelector('.loading__message') || null;
    if (this.element && !this.messageElement) {
      this.messageElement = document.createElement('div');
      this.messageElement.className = 'loading__message';
      this.element.appendChild(this.messageElement);
    }
  },

  show(message = '') {
    if (!this.element) this.init();
    if (this.messageElement) {
      this.messageElement.textContent = message;
      this.messageElement.hidden = !message;
    }
    this.element.classList.add('active');
  },

  hide() {
    if (!this.element) this.init();
    this.element.classList.remove('active');
    if (this.messageElement) {
      this.messageElement.textContent = '';
      this.messageElement.hidden = true;
    }
  }
};

/**
 * Custom confirm dialog to replace native confirm()
 * Usage: const confirmed = await Confirm.show('Delete this item?', 'Item');
 */
const Confirm = {
  modal: null,
  typeEl: null,
  messageEl: null,
  confirmBtn: null,
  cancelBtn: null,
  resolvePromise: null,

  init() {
    this.modal = document.getElementById('delete-modal');
    if (!this.modal) {
      // Create modal if it doesn't exist
      this.modal = document.createElement('div');
      this.modal.id = 'delete-modal';
      this.modal.className = 'modal';
      this.modal.innerHTML = `
        <div class="modal__backdrop"></div>
        <div class="lightbox__container lightbox__container--text">
          <div class="lightbox__text-content">
            <h2>Delete <span id="delete-type">Item</span>?</h2>
            <p id="delete-message">Are you sure you want to delete this item?</p>
            <div class="modal__actions">
              <button class="btn btn--secondary" id="cancel-delete-btn">Cancel</button>
              <button class="btn btn--danger" id="confirm-delete-btn">Delete</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(this.modal);
    }

    this.typeEl = document.getElementById('delete-type');
    this.messageEl = document.getElementById('delete-message');
    this.confirmBtn = document.getElementById('confirm-delete-btn');
    this.cancelBtn = document.getElementById('cancel-delete-btn');

    // Bind events once
    this.confirmBtn.addEventListener('click', () => this.resolve(true));
    this.cancelBtn.addEventListener('click', () => this.resolve(false));
    this.modal.querySelector('.modal__backdrop').addEventListener('click', () => this.resolve(false));

    // Escape key to cancel
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal.classList.contains('active')) {
        this.resolve(false);
      }
    });
  },

  resolve(result) {
    if (this.resolvePromise) {
      this.modal.classList.remove('active');
      this.resolvePromise(result);
      this.resolvePromise = null;
    }
  },

  /**
   * Show confirmation dialog
   * @param {string} message - The confirmation message
   * @param {string} itemType - Type of item being deleted (e.g., 'Image', 'Video', 'Share Link')
   * @returns {Promise<boolean>} - Resolves to true if confirmed, false if cancelled
   */
  show(message, itemType = 'Item') {
    if (!this.modal) this.init();

    this.typeEl.textContent = itemType;
    this.messageEl.textContent = message;
    this.modal.classList.add('active');

    return new Promise((resolve) => {
      this.resolvePromise = resolve;
    });
  }
};
