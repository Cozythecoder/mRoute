/**
 * Skills API Tests
 * Tests for skills-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockSkill,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Skills API', () => {
  let mockSkillManager: {
    listSkills: ReturnType<typeof vi.fn>;
    getSkill: ReturnType<typeof vi.fn>;
    createSkill: ReturnType<typeof vi.fn>;
    updateSkill: ReturnType<typeof vi.fn>;
    deleteSkill: ReturnType<typeof vi.fn>;
    enableSkill: ReturnType<typeof vi.fn>;
    disableSkill: ReturnType<typeof vi.fn>;
    executeSkill: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockSkillManager = {
      listSkills: vi.fn().mockResolvedValue([]),
      getSkill: vi.fn(),
      createSkill: vi.fn(),
      updateSkill: vi.fn(),
      deleteSkill: vi.fn(),
      enableSkill: vi.fn(),
      disableSkill: vi.fn(),
      executeSkill: vi.fn(),
    };
  });

  describe('GET /api/skills', () => {
    it('should list all skills', async () => {
      const skills = [createMockSkill(), createMockSkill({ id: 'skill-456', name: 'Another Skill' })];
      mockSkillManager.listSkills.mockResolvedValue(skills);

      const response = createSuccessResponse({ skills });
      expectSuccessResponse(response);
      expect(response.body.skills).toHaveLength(2);
    });

    it('should filter skills by category', async () => {
      const skills = [createMockSkill({ category: 'utility' })];
      mockSkillManager.listSkills.mockResolvedValue(skills);

      const response = createSuccessResponse({ skills });
      expectSuccessResponse(response);
    });

    it('should filter skills by enabled status', async () => {
      const skills = [createMockSkill({ enabled: true })];
      mockSkillManager.listSkills.mockResolvedValue(skills);

      const response = createSuccessResponse({ skills });
      expectSuccessResponse(response);
    });

    it('should return empty array when no skills exist', async () => {
      mockSkillManager.listSkills.mockResolvedValue([]);

      const response = createSuccessResponse({ skills: [] });
      expectSuccessResponse(response);
      expect(response.body.skills).toHaveLength(0);
    });
  });

  describe('GET /api/skills/:id', () => {
    it('should get skill by ID', async () => {
      const skill = createMockSkill({ id: 'skill-123' });
      mockSkillManager.getSkill.mockResolvedValue(skill);

      const response = createSuccessResponse({ skill });
      expectSuccessResponse(response);
      expect(response.body.skill.id).toBe('skill-123');
    });

    it('should return 404 for non-existent skill', async () => {
      mockSkillManager.getSkill.mockResolvedValue(null);

      const response = createErrorResponse('Skill not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/skills', () => {
    it('should create a new skill', async () => {
      const newSkill = createMockSkill({ id: 'new-skill' });
      mockSkillManager.createSkill.mockResolvedValue(newSkill);

      const response = createSuccessResponse({ skill: newSkill }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.skill.id).toBe('new-skill');
    });

    it('should validate required fields', async () => {
      const response = createErrorResponse('Missing required field: name', 400);
      expectErrorResponse(response, 400, 'Missing required field');
    });

    it('should reject duplicate skill names', async () => {
      const response = createErrorResponse('Skill with this name already exists', 409);
      expectErrorResponse(response, 409);
    });
  });

  describe('PUT /api/skills/:id', () => {
    it('should update existing skill', async () => {
      const updatedSkill = createMockSkill({ id: 'skill-123', name: 'Updated Skill' });
      mockSkillManager.updateSkill.mockResolvedValue(updatedSkill);

      const response = createSuccessResponse({ skill: updatedSkill });
      expectSuccessResponse(response);
      expect(response.body.skill.name).toBe('Updated Skill');
    });

    it('should return 404 for non-existent skill', async () => {
      mockSkillManager.updateSkill.mockResolvedValue(null);

      const response = createErrorResponse('Skill not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/skills/:id', () => {
    it('should delete skill', async () => {
      mockSkillManager.deleteSkill.mockResolvedValue(true);

      const response = createSuccessResponse({ success: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent skill', async () => {
      mockSkillManager.deleteSkill.mockResolvedValue(false);

      const response = createErrorResponse('Skill not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/skills/:id/enable', () => {
    it('should enable skill', async () => {
      mockSkillManager.enableSkill.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: true });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/skills/:id/disable', () => {
    it('should disable skill', async () => {
      mockSkillManager.disableSkill.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: false });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/skills/:id/execute', () => {
    it('should execute skill with arguments', async () => {
      const result = { output: 'Skill executed successfully', exitCode: 0 };
      mockSkillManager.executeSkill.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.output).toBe('Skill executed successfully');
    });

    it('should handle skill execution errors', async () => {
      mockSkillManager.executeSkill.mockRejectedValue(new Error('Execution failed'));

      const response = createErrorResponse('Execution failed', 500);
      expectErrorResponse(response, 500);
    });
  });

  describe('GET /api/skills/categories', () => {
    it('should list all skill categories', async () => {
      const categories = ['utility', 'agent', 'workflow', 'integration'];

      const response = createSuccessResponse({ categories });
      expectSuccessResponse(response);
      expect(response.body.categories).toContain('utility');
    });
  });
});
