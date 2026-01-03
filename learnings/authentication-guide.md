# Authentication Guide

## Current State: Nginx Basic Auth

**What it is:** HTTP Basic Auth at the web server level.

**Pros:**
- Simple setup, no code changes
- Good for personal/small team use

**Cons:**
- No user management (static password file)
- No sign-up flow, password recovery, MFA
- Browser popup feels outdated
- No session management

---

## Authentication Options

### 1. Simple In-App Auth (DIY)

Add a login page with proper HTML form:
```html
<form action="/login" method="POST">
  <input type="text" name="username" autocomplete="username">
  <input type="password" name="password" autocomplete="current-password">
  <button type="submit">Log In</button>
</form>
```

Use `express-session` + hashed passwords in JSON/SQLite.

**Pros:** Full control, no external dependencies  
**Cons:** You build everything (password reset, security, etc.)

---

### 2. Lightweight Auth Services

| Service | Type | Best For |
|---------|------|----------|
| **Clerk** | Hosted | Easy setup, polished UI, generous free tier |
| **Lucia** | Self-hosted | Learning, full control, lightweight |
| **NextAuth** | Framework | Next.js projects |

#### Clerk
- Hosted login pages (or embeddable components)
- Google/GitHub/Email sign-in out of the box
- User dashboard included
- Free tier: 10,000 monthly active users

#### Lucia
- Self-hosted, you own the data
- Lightweight (no vendor lock-in)
- Good for learning auth concepts
- More setup work than Clerk

---

### 3. Enterprise: WorkOS

**Features:** SSO (SAML, Google, Microsoft), directory sync, audit logs, MFA.

**Best for:** B2B SaaS selling to companies.

**Overkill for:** Personal tools, small teams.

---

## Password Manager Compatibility

Password managers need:
1. A `<form>` element
2. `<input type="text" autocomplete="username">`
3. `<input type="password" autocomplete="current-password">`
4. Native form submission (not intercepted AJAX)

**Common issues:**
- Using `type="text"` for password field
- Missing `autocomplete` attributes
- SPA rendering confusing the browser

---

## Recommendation for Storyboard Tool

**Quick wins:**
1. Add proper login form with `autocomplete` attributes
2. Use Clerk for minimal setup + polished experience

**If you want to learn:**
- Implement Lucia for self-hosted auth

**If you plan to sell:**
- Consider WorkOS for enterprise SSO
