# TODO Later

Low-priority issues and enhancements to address when time permits.

---

## Bugs

### Renaming active project fails
- **Status**: Open
- **Description**: Renaming a project that is currently active throws an error. Renaming non-active projects works fine.
- **Likely cause**: The active project's directory may be locked by file watchers or open file handles.
- **Potential fix**: Before renaming, close all watchers for the project, perform the rename, then reinitialize watchers with the new name.

---

## Enhancements

### Customize Clerk UI to match app theme
- **Status**: Open
- **Description**: The Clerk sign-in modal and user button use default styling (white/purple) which clashes with our dark UI.
- **Options**:
  - Use Clerk's `appearance` prop to customize colors, fonts, and borders
  - Match our dark background (`#1a1a1a`), gold accent (`#c9a227`), and Inter font
  - Can customize: sign-in modal, user button, dropdown menu
- **Docs**: https://clerk.com/docs/customization/overview
