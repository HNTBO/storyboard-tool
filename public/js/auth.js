/**
 * auth.js - Clerk authentication helper for Storyboard Tool
 *
 * Usage:
 *   await initClerk();           // Initialize Clerk (call once on page load)
 *   await requireAuth();         // Ensure user is signed in (redirects if not)
 *   const token = await getAuthToken();  // Get JWT for API calls
 *   const user = getCurrentUser();       // Get current user object
 *   await signOut();             // Sign out
 */

let clerkLoaded = false;
let clerkConfig = null;

/**
 * Initialize Clerk by loading the SDK from CDN
 * Must be called before any other auth functions
 */
async function initClerk() {
  if (clerkLoaded && window.Clerk) return window.Clerk;

  // Get config from backend (publishable key)
  if (!clerkConfig) {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) throw new Error('Failed to fetch config');
      clerkConfig = await res.json();
    } catch (err) {
      console.error('[Auth] Failed to load Clerk config:', err);
      throw err;
    }
  }

  if (!clerkConfig.clerkPublishableKey) {
    console.warn('[Auth] Clerk not configured - running without authentication');
    return null;
  }

  // Load Clerk script from CDN
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js';
    // Do NOT set data-clerk-publishable-key — initialize programmatically
    // to ensure UI components (openSignIn, mountUserButton, etc.) are loaded
    script.async = true;
    script.crossOrigin = 'anonymous';

    script.onload = async () => {
      try {
        const clerk = new window.Clerk(clerkConfig.clerkPublishableKey);
        await clerk.load();
        window.Clerk = clerk;
        clerkLoaded = true;
        console.log('[Auth] Clerk loaded successfully');
        resolve(clerk);
      } catch (err) {
        console.error('[Auth] Failed to initialize Clerk:', err);
        reject(err);
      }
    };

    script.onerror = (err) => {
      console.error('[Auth] Failed to load Clerk script:', err);
      reject(new Error('Failed to load Clerk'));
    };

    document.head.appendChild(script);
  });
}

/**
 * Check if we're in share mode (public read-only view)
 * Checks both /share/ path and ?share= query parameter
 */
function isShareMode() {
  if (window.location.pathname.startsWith('/share/')) {
    return true;
  }
  // Also check for share query parameter (used on detail pages)
  const params = new URLSearchParams(window.location.search);
  return params.has('share');
}

/**
 * Ensure user is authenticated
 * Opens sign-in modal if not signed in
 * Returns true if authenticated, false if auth flow started
 */
async function requireAuth() {
  // Share mode doesn't require auth
  if (isShareMode()) {
    return true;
  }

  const clerk = await initClerk();

  // If Clerk isn't configured, allow access (dev mode)
  if (!clerk) {
    console.warn('[Auth] Running without authentication');
    return true;
  }

  // Wait for Clerk to fully load and check session state
  // This handles the case where the page just reloaded after sign-in
  if (!clerk.user) {
    // Clerk may still be loading session, wait a bit
    await new Promise(resolve => {
      // Check if there's a session being loaded
      if (clerk.session) {
        resolve();
        return;
      }

      // Wait for auth state to settle (max 3 seconds)
      let attempts = 0;
      const checkAuth = setInterval(() => {
        attempts++;
        if (clerk.user || clerk.session || attempts > 30) {
          clearInterval(checkAuth);
          resolve();
        }
      }, 100);
    });
  }

  if (clerk.user) {
    return true;
  }

  // Not signed in - open sign-in modal
  console.log('[Auth] User not signed in, opening sign-in');
  clerk.openSignIn({
    afterSignInUrl: window.location.href,
    afterSignUpUrl: window.location.href,
  });

  return false;
}

/**
 * Get the session token for API calls
 * Returns null if not signed in or Clerk not configured
 */
async function getAuthToken() {
  // Share mode uses token in URL, not Clerk auth
  if (isShareMode()) {
    return null;
  }

  if (!window.Clerk?.session) {
    return null;
  }

  try {
    return await window.Clerk.session.getToken();
  } catch (err) {
    console.error('[Auth] Failed to get token:', err);
    return null;
  }
}

/**
 * Get the current user object
 * Returns null if not signed in
 */
function getCurrentUser() {
  return window.Clerk?.user || null;
}

/**
 * Sign out the current user
 */
async function signOut() {
  if (!window.Clerk) return;
  await window.Clerk.signOut();
  window.location.href = '/';
}

/**
 * Mount the user button (avatar with dropdown menu)
 * @param {HTMLElement|string} element - Element or selector to mount into
 */
function mountUserButton(element) {
  if (!window.Clerk) return;

  const el = typeof element === 'string' ? document.querySelector(element) : element;
  if (!el) {
    console.error('[Auth] Cannot mount user button: element not found');
    return;
  }

  window.Clerk.mountUserButton(el, {
    afterSignOutUrl: '/',
  });
}

/**
 * Mount sign-in component
 * @param {HTMLElement|string} element - Element or selector to mount into
 */
function mountSignIn(element) {
  if (!window.Clerk) return;

  const el = typeof element === 'string' ? document.querySelector(element) : element;
  if (!el) {
    console.error('[Auth] Cannot mount sign-in: element not found');
    return;
  }

  window.Clerk.mountSignIn(el, {
    afterSignInUrl: window.location.href,
    afterSignUpUrl: window.location.href,
  });
}

// Export for use in other scripts
window.StoryboardAuth = {
  initClerk,
  requireAuth,
  getAuthToken,
  getCurrentUser,
  signOut,
  mountUserButton,
  mountSignIn,
  isShareMode,
};
