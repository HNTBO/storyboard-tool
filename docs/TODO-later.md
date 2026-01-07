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

(none yet)
