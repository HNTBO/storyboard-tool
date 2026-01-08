# TypeScript Migration Guide

## Why TypeScript?

| Aspect | JavaScript | TypeScript |
|--------|------------|------------|
| **Error Detection** | Runtime (crashes) | Compile-time (before you run) |
| **IDE Support** | Good | Excellent (autocomplete, refactoring) |
| **API Contracts** | Comments, hope | Enforced interfaces |
| **Refactoring** | Risky | Safe (IDE catches all usages) |

---

## Incremental Migration Strategy

### Phase 1: Setup (No Code Changes)

```bash
npm install --save-dev typescript @types/node @types/express
```

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "CommonJS",
    "strict": false,
    "allowJs": true,
    "checkJs": false,
    "outDir": "./dist",
    "rootDir": "./",
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["server.ts", "src/**/*"],
  "exclude": ["node_modules", "public"]
}
```

**Key:** `allowJs: true` lets you keep `.js` files alongside `.ts`.

---

### Phase 2: Convert Backend First

1. Rename `server.js` → `server.ts`
2. Add type annotations
3. Create interfaces for data structures

**Example:**
```typescript
interface Shot {
  id: string;
  title: string;
  folderName: string;
  thumbnailPath: string | null;
  status: 'empty' | 'wip' | 'review' | 'done';
}

interface Storyboard {
  cards: Shot[];
  config: { columns: number; showStatus: boolean; showTitles: boolean };
}

async function readStoryboard(): Promise<Storyboard> {
  const data = await fs.readFile(storyboardPath, 'utf-8');
  return JSON.parse(data) as Storyboard;
}
```

---

### Phase 3: Shared Types

```
Storyboard_Tool/
├── types/
│   ├── storyboard.d.ts
│   ├── entities.d.ts
│   └── api.d.ts
├── server.ts
└── public/js/  # Frontend stays JS
```

---

### Phase 4: Frontend (Optional)

**Option A: JSDoc + @ts-check (Recommended Start)**
```javascript
// @ts-check
/** @typedef {{ id: string, title: string }} Shot */
/** @param {Shot} shot */
function createCard(shot) { /* IDE knows shot.id */ }
```

**Option B: Full TypeScript with Bundler**
- Use esbuild or Vite
- Compiles `.ts` → `.js` for browser

---

## Migration Summary

| Phase | Effort | Impact |
|-------|--------|--------|
| Setup tsconfig | 5 min | Foundation |
| Convert server.ts | 2-3 hours | Type-safe API |
| Shared types | 1 hour | Single source of truth |
| Frontend JSDoc | Gradual | Better IDE support |
| Frontend bundler | 2-4 hours | Full TS everywhere |
