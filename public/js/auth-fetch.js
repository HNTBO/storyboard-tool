/**
 * auth-fetch.js - Authenticated fetch wrapper for Storyboard Tool
 *
 * This module wraps the native fetch API to automatically include
 * Clerk authentication tokens in requests.
 *
 * Usage:
 *   // Replace fetch() with authFetch()
 *   const response = await authFetch('/api/storyboard');
 *
 *   // Or override the global fetch (do this early in your app)
 *   enableAuthFetch();
 */

// Store the original fetch immediately, before anything else runs
const _nativeFetch = window.fetch.bind(window);

/**
 * Fetch wrapper that includes auth token in requests
 * Falls back to regular fetch if auth is not available
 */
async function authFetch(url, options = {}) {
  // Convert URL object to string if needed
  const urlString = typeof url === 'string' ? url : url.toString();

  // Don't intercept Clerk's own API calls - use native fetch
  if (urlString.includes('clerk.') || urlString.includes('.clerk.')) {
    return _nativeFetch(url, options);
  }

  // Don't add auth to share API endpoints
  const isShareEndpoint = urlString.includes('/api/share/') || urlString.includes('/share/');

  // Don't add auth to config endpoint (needed before auth is set up)
  const isConfigEndpoint = urlString === '/api/config';

  // Get auth token if available and not a public endpoint
  let token = null;
  if (!isShareEndpoint && !isConfigEndpoint && window.StoryboardAuth?.getAuthToken) {
    try {
      token = await window.StoryboardAuth.getAuthToken();
    } catch (err) {
      console.warn('[AuthFetch] Failed to get auth token:', err);
    }
  }

  // Build headers
  const headers = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Make the request using native fetch
  const response = await _nativeFetch(url, {
    ...options,
    headers,
  });

  // Handle 401 Unauthorized - redirect to sign in
  if (response.status === 401 && !isShareEndpoint && !isConfigEndpoint) {
    console.warn('[AuthFetch] Received 401, user may need to sign in');
    // Optionally trigger sign-in flow
    if (window.StoryboardAuth?.requireAuth) {
      window.StoryboardAuth.requireAuth();
    }
  }

  return response;
}

/**
 * Override the global fetch function to use authFetch
 * Call this early in your application before any API calls
 */
let _authFetchEnabled = false;

function enableAuthFetch() {
  if (_authFetchEnabled) {
    console.warn('[AuthFetch] Already enabled');
    return;
  }

  _authFetchEnabled = true;
  window.fetch = authFetch;
  console.log('[AuthFetch] Global fetch override enabled');
}

/**
 * Restore the original fetch function
 */
function disableAuthFetch() {
  if (_authFetchEnabled) {
    window.fetch = _nativeFetch;
    _authFetchEnabled = false;
    console.log('[AuthFetch] Global fetch override disabled');
  }
}

// Export for use in other scripts
window.authFetch = authFetch;
window.enableAuthFetch = enableAuthFetch;
window.disableAuthFetch = disableAuthFetch;
