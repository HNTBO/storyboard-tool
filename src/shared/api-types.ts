import type {
  AgentCommandResponse,
  AgentMutationMetadata,
  EntityCollection,
  EntityKind,
  ProjectName,
  StoryboardCard,
  StoryboardData
} from "./domain";

export interface ApiErrorResponse {
  error: string;
}

export interface ProjectsResponse {
  projects: ProjectName[];
  active: ProjectName;
}

export interface CreateProjectRequest {
  name: string;
  initialSlots?: number;
}

export interface CreateProjectResponse {
  success: boolean;
  project: ProjectName;
}

export interface SwitchProjectRequest {
  name: ProjectName;
}

export interface RenameProjectRequest {
  newName: string;
}

export interface RenameProjectResponse {
  success: boolean;
  oldName: ProjectName;
  newName: ProjectName;
}

export type StoryboardResponse = StoryboardData;

export type EntityCollectionResponse = EntityCollection;

export interface EntityRouteParams {
  kind: EntityKind;
  id?: string;
}

export interface AgentReadProjectResponse {
  project: ProjectName;
  storyboard: StoryboardData;
  entities: Partial<Record<EntityKind, EntityCollection>>;
}

export interface AgentCreateStoryboardCardRequest {
  card: Partial<StoryboardCard>;
  metadata?: AgentMutationMetadata;
}

export interface AgentUpdateStoryboardCardRequest {
  patch: Partial<StoryboardCard>;
  metadata?: AgentMutationMetadata;
}

export interface AgentReorderStoryboardCardsRequest {
  orderedIds?: string[];
  positions?: Array<{
    id: string;
    gridPosition: number;
  }>;
  metadata?: AgentMutationMetadata;
}

export interface AgentEntityMutationRequest {
  item: Record<string, unknown>;
  metadata?: AgentMutationMetadata;
}

export interface AgentEntityPatchRequest {
  patch: Record<string, unknown>;
  metadata?: AgentMutationMetadata;
}

export type AgentApiResponse<TData = unknown> = AgentCommandResponse<TData>;
