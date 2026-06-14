import { z } from "zod";
import type {
  DesktopConfigFile,
  EntityCollection,
  ProjectsConfigFile,
  SharesFile,
  StoryboardData
} from "./domain";

export const ProjectNameSchema = z.string().min(1);

export const ProjectsConfigFileSchema = z.object({
  _comment: z.string().optional(),
  _updated: z.string().optional(),
  defaultProjectsDir: z.string().optional(),
  lastUsedProject: ProjectNameSchema.optional(),
  projects: z.record(z.string(), z.string()).optional()
}).passthrough();

export const DesktopConfigFileSchema = z.object({
  projectsDir: z.string().optional(),
  activeProject: ProjectNameSchema.optional()
}).passthrough();

export const GridConfigSchema = z.object({
  columns: z.number().int().positive(),
  layout: z.string(),
  totalSlots: z.number().int().nonnegative(),
  showStatus: z.boolean().optional(),
  showTitle: z.boolean().optional(),
  showVideoLabels: z.boolean().optional(),
  hideAiButtons: z.boolean().optional(),
  hideCharacters: z.boolean().optional(),
  hideLocations: z.boolean().optional(),
  hideObjects: z.boolean().optional()
}).passthrough();

export const StoryboardCardSchema = z.object({
  id: z.string().min(1),
  gridPosition: z.number().int().nonnegative().optional(),
  position: z.number().int().nonnegative().optional(),
  title: z.string().optional(),
  folderName: z.string().optional(),
  thumbnail: z.string().nullable().optional(),
  status: z.string().optional(),
  hasVideos: z.boolean().optional(),
  videoCount: z.number().int().nonnegative().optional(),
  prompt: z.string().optional(),
  notes: z.string().optional()
}).passthrough();

export const StoryboardDataSchema = z.object({
  version: z.number().int().positive(),
  gridConfig: GridConfigSchema,
  cards: z.array(StoryboardCardSchema)
}).passthrough();

export const EntityCardSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  thumbnail: z.string().nullable().optional(),
  position: z.number().int().nonnegative().optional(),
  prompt: z.string().optional(),
  notes: z.string().optional()
}).passthrough();

export const EntityCollectionSchema = z.object({
  version: z.number().int().positive(),
  items: z.array(EntityCardSchema)
}).passthrough();

export const ShareLinkSchema = z.object({
  token: z.string().min(1),
  createdAt: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
  readOnly: z.boolean().optional()
}).passthrough();

export const SharesFileSchema = z.object({
  shares: z.array(ShareLinkSchema)
}).passthrough();

export function parseProjectsConfigFile(input: unknown): ProjectsConfigFile {
  return ProjectsConfigFileSchema.parse(input) as ProjectsConfigFile;
}

export function parseDesktopConfigFile(input: unknown): DesktopConfigFile {
  return DesktopConfigFileSchema.parse(input) as DesktopConfigFile;
}

export function parseStoryboardData(input: unknown): StoryboardData {
  return StoryboardDataSchema.parse(input) as StoryboardData;
}

export function parseEntityCollection(input: unknown): EntityCollection {
  return EntityCollectionSchema.parse(input) as EntityCollection;
}

export function parseSharesFile(input: unknown): SharesFile {
  return SharesFileSchema.parse(input) as SharesFile;
}
