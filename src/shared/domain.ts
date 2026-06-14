export type ProjectName = string;

export type EntityKind = "characters" | "locations" | "objects";

export type CardKind = "storyboard" | EntityKind;

export type AppMode = "ui" | "openclaw" | "test";

export interface StoryboardProject {
  name: ProjectName;
  projectsDir: string;
  projectDir: string;
}

export interface ProjectsConfigFile {
  defaultProjectsDir?: string;
  lastUsedProject?: ProjectName;
  projects?: Record<ProjectName, string>;
}

export interface DesktopConfigFile {
  projectsDir?: string;
  activeProject?: ProjectName;
}

export interface GridConfig {
  columns: number;
  layout: "fixed" | "responsive" | string;
  totalSlots: number;
  showStatus?: boolean;
  showTitle?: boolean;
  showVideoLabels?: boolean;
  hideAiButtons?: boolean;
  hideCharacters?: boolean;
  hideLocations?: boolean;
  hideObjects?: boolean;
}

export interface StoryboardData {
  version: number;
  gridConfig: GridConfig;
  cards: StoryboardCard[];
}

export interface StoryboardCard {
  id: string;
  gridPosition?: number;
  position?: number;
  title?: string;
  folderName?: string;
  thumbnail?: string | null;
  status?: string;
  hasVideos?: boolean;
  videoCount?: number;
  prompt?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface EntityCollection<TItem extends EntityCard = EntityCard> {
  version: number;
  items: TItem[];
}

export interface EntityCard {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  thumbnail?: string | null;
  position?: number;
  prompt?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface ShareLink {
  token: string;
  createdAt?: string;
  expiresAt?: string | null;
  readOnly?: boolean;
  [key: string]: unknown;
}

export interface SharesFile {
  shares: ShareLink[];
}

export interface AgentMutationMetadata {
  source: AppMode;
  requestId?: string;
  dryRun?: boolean;
}

export interface AgentError {
  code: string;
  message: string;
  details?: unknown;
}

export interface AgentCommandResponse<TData = unknown> {
  ok: boolean;
  data?: TData;
  error?: AgentError;
}
