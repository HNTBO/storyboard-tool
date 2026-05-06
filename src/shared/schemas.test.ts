import { describe, expect, it } from "vitest";
import {
  parseDesktopConfigFile,
  parseEntityCollection,
  parseProjectsConfigFile,
  parseSharesFile,
  parseStoryboardData
} from "./schemas";

describe("project JSON schemas", () => {
  it("accepts a valid projects config file", () => {
    const parsed = parseProjectsConfigFile({
      defaultProjectsDir: "C:\\Projects\\Storyboard_Projects",
      lastUsedProject: "Castlevania",
      projects: {
        Castlevania: "C:\\Projects\\Storyboard_Projects\\Castlevania"
      }
    });

    expect(parsed.lastUsedProject).toBe("Castlevania");
  });

  it("accepts a valid desktop config file", () => {
    const parsed = parseDesktopConfigFile({
      projectsDir: "C:\\Projects\\Storyboard_Projects",
      activeProject: "Castlevania"
    });

    expect(parsed.activeProject).toBe("Castlevania");
  });

  it("accepts valid storyboard data", () => {
    const parsed = parseStoryboardData({
      version: 1,
      gridConfig: {
        columns: 10,
        layout: "fixed",
        totalSlots: 50
      },
      cards: [
        {
          id: "shot-001",
          title: "Opening",
          position: 0,
          folderName: "001_Opening",
          thumbnail: null
        }
      ]
    });

    expect(parsed.cards).toHaveLength(1);
  });

  it("rejects storyboard data without a cards array", () => {
    expect(() => parseStoryboardData({
      version: 1,
      gridConfig: {
        columns: 10,
        layout: "fixed",
        totalSlots: 50
      }
    })).toThrow();
  });

  it("accepts valid entity collections", () => {
    const parsed = parseEntityCollection({
      version: 1,
      items: [
        {
          id: "character-001",
          name: "Hero",
          thumbnail: null
        }
      ]
    });

    expect(parsed.items[0]?.id).toBe("character-001");
  });

  it("accepts valid shares files", () => {
    const parsed = parseSharesFile({
      shares: [
        {
          token: "abc123",
          readOnly: true
        }
      ]
    });

    expect(parsed.shares[0]?.token).toBe("abc123");
  });
});
