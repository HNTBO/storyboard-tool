export interface GetProjectsDirResult {
  projectsDir: string | null;
  activeProject: string | null;
}

export interface ChooseProjectResult {
  success?: boolean;
  projectsDir?: string;
  activeProject?: string;
  projectDir?: string;
  error?: string;
}

export interface CreateStoryboardProjectOptions {
  name: string;
  initialSlots?: number;
}
