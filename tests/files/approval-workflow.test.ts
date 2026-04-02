/**
 * Approval Workflow Tests
 * Tests for file operation approval workflow
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import {
  requestApproval,
  approveRequest,
  rejectRequest,
  getApprovalRequest,
  listPendingApprovals,
  applyEdit,
  writeFile,
  generateDiff,
  configureFileService,
  getFileServiceConfig,
  FileOperationError,
} from '../../apps/web/server/utils/file-service';

describe('Approval Workflow', () => {
  let tempDir: string;
  let testFiles: string[] = [];

  beforeEach(async () => {
    tempDir = join(tmpdir(), `mroute-test-${randomBytes(4).toString('hex')}`);
    await fs.mkdir(tempDir, { recursive: true });
    configureFileService({ rootPath: tempDir, requireApproval: true });
    testFiles = [];
  });

  afterEach(async () => {
    for (const file of testFiles) {
      try {
        await fs.unlink(file);
      } catch {
        // Ignore errors during cleanup
      }
    }
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore errors during cleanup
    }
  });

  async function createTempFile(content: string, filename = 'test.txt'): Promise<string> {
    const filepath = join(tempDir, filename);
    await fs.writeFile(filepath, content, 'utf-8');
    testFiles.push(filepath);
    return filename;
  }

  describe('request creation', () => {
    it('should create approval request for edits', async () => {
      await createTempFile('original content');

      const diff = await generateDiff({
        path: 'test.txt',
        oldString: 'original',
        newString: 'modified',
      });

      const request = await requestApproval(diff);

      expect(request).toMatchObject({
        type: 'edit',
        path: 'test.txt',
        approved: undefined,
      });
      expect(request.id).toBeDefined();
      expect(request.timestamp).toBeInstanceOf(Date);
      expect(request.diff).toBeDefined();
      expect(request.preview).toBeDefined();
    });

    it('should create approval request for new files', async () => {
      const diff = await generateDiff({
        path: 'new-file.txt',
        oldString: '',
        newString: 'new content',
      });

      const request = await requestApproval(diff);

      expect(request).toMatchObject({
        type: 'write',
        path: 'new-file.txt',
      });
      expect(request.diff).toBeDefined();
    });

    it('should generate unique IDs', async () => {
      await createTempFile('content', 'file1.txt');
      await createTempFile('content', 'file2.txt');

      const diff1 = await generateDiff({ path: 'file1.txt', oldString: 'content', newString: 'modified1' });
      const diff2 = await generateDiff({ path: 'file2.txt', oldString: 'content', newString: 'modified2' });

      const request1 = await requestApproval(diff1);
      const request2 = await requestApproval(diff2);

      expect(request1.id).not.toBe(request2.id);
    });

    it('should include preview of changes', async () => {
      await createTempFile('original content that is somewhat long');

      const diff = await generateDiff({
        path: 'test.txt',
        oldString: 'original',
        newString: 'modified',
      });

      const request = await requestApproval(diff);

      expect(request.preview).toBeDefined();
      expect(typeof request.preview).toBe('string');
    });
  });

  describe('approval retrieval', () => {
    it('should retrieve approval by ID', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);

      const retrieved = getApprovalRequest(request.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(request.id);
      expect(retrieved?.path).toBe('test.txt');
    });

    it('should return undefined for non-existent ID', async () => {
      const retrieved = getApprovalRequest('non-existent-id');
      expect(retrieved).toBeUndefined();
    });
  });

  describe('approve action', () => {
    it('should mark request as approved', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);

      const success = approveRequest(request.id);

      expect(success).toBe(true);

      const retrieved = getApprovalRequest(request.id);
      expect(retrieved?.approved).toBe(true);
    });

    it('should return false for non-existent request', async () => {
      const success = approveRequest('non-existent');
      expect(success).toBe(false);
    });
  });

  describe('reject action', () => {
    it('should mark request as rejected', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);

      const success = rejectRequest(request.id);

      expect(success).toBe(true);

      const retrieved = getApprovalRequest(request.id);
      expect(retrieved?.approved).toBe(false);
    });

    it('should return false for non-existent request', async () => {
      const success = rejectRequest('non-existent');
      expect(success).toBe(false);
    });
  });

  describe('pending approvals list', () => {
    it('should return only unprocessed approvals', async () => {
      await createTempFile('content1', 'file1.txt');
      await createTempFile('content2', 'file2.txt');
      await createTempFile('content3', 'file3.txt');

      const diff1 = await generateDiff({ path: 'file1.txt', oldString: 'content1', newString: 'mod1' });
      const diff2 = await generateDiff({ path: 'file2.txt', oldString: 'content2', newString: 'mod2' });
      const diff3 = await generateDiff({ path: 'file3.txt', oldString: 'content3', newString: 'mod3' });

      const req1 = await requestApproval(diff1);
      const req2 = await requestApproval(diff2);
      const req3 = await requestApproval(diff3);

      // Approve and reject some
      approveRequest(req1.id);
      rejectRequest(req2.id);
      // req3 remains pending

      const pending = listPendingApprovals();

      // Only req3 should be pending
      expect(pending.find(r => r.id === req3.id)).toBeDefined();
      expect(pending.find(r => r.id === req1.id)).toBeUndefined();
      expect(pending.find(r => r.id === req2.id)).toBeUndefined();
    });

    it('should not include approved/rejected in pending list', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);
      approveRequest(request.id);

      const pending = listPendingApprovals();
      // The approved request should not be in the pending list
      expect(pending.find(r => r.id === request.id)).toBeUndefined();
    });

    it('should include relevant fields in pending list', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);

      const pending = listPendingApprovals();

      // Verify the specific request is in the pending list
      const foundRequest = pending.find(r => r.id === request.id);
      expect(foundRequest).toBeDefined();
      expect(foundRequest?.type).toBe('edit');
      expect(foundRequest?.path).toBe('test.txt');
      expect(foundRequest?.timestamp).toBeInstanceOf(Date);
    });
  });

  describe('apply edit with approval', () => {
    it('should apply edit when approved', async () => {
      await createTempFile('original content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'original', newString: 'modified' });
      const request = await requestApproval(diff);
      approveRequest(request.id);

      await applyEdit({
        path: 'test.txt',
        oldString: 'original',
        newString: 'modified',
        approvalId: request.id,
      });

      const content = await fs.readFile(join(tempDir, 'test.txt'), 'utf-8');
      expect(content).toBe('modified content');
    });

    it('should fail without approval ID', async () => {
      await createTempFile('content');

      await expect(
        applyEdit({
          path: 'test.txt',
          oldString: 'content',
          newString: 'modified',
        })
      ).rejects.toThrow(FileOperationError);
    });

    it('should fail with invalid approval ID', async () => {
      await createTempFile('content');

      await expect(
        applyEdit({
          path: 'test.txt',
          oldString: 'content',
          newString: 'modified',
          approvalId: 'invalid-id',
        })
      ).rejects.toThrow(FileOperationError);
    });

    it('should fail when not approved', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);
      // Don't approve - keep pending

      await expect(
        applyEdit({
          path: 'test.txt',
          oldString: 'content',
          newString: 'modified',
          approvalId: request.id,
        })
      ).rejects.toThrow(FileOperationError);
    });

    it('should fail when rejected', async () => {
      await createTempFile('content');

      const diff = await generateDiff({ path: 'test.txt', oldString: 'content', newString: 'modified' });
      const request = await requestApproval(diff);
      rejectRequest(request.id);

      await expect(
        applyEdit({
          path: 'test.txt',
          oldString: 'content',
          newString: 'modified',
          approvalId: request.id,
        })
      ).rejects.toThrow(FileOperationError);
    });
  });

  describe('write file with approval', () => {
    it('should write file when approved', async () => {
      const diff = await generateDiff({ path: 'new.txt', oldString: '', newString: 'new content' });
      const request = await requestApproval(diff);
      approveRequest(request.id);

      await writeFile({
        path: 'new.txt',
        content: 'new content',
        approvalId: request.id,
      });

      const content = await fs.readFile(join(tempDir, 'new.txt'), 'utf-8');
      expect(content).toBe('new content');

      testFiles.push(join(tempDir, 'new.txt'));
    });

    it('should fail without approval when required', async () => {
      await expect(
        writeFile({
          path: 'test.txt',
          content: 'content',
        })
      ).rejects.toThrow(FileOperationError);
    });

    it('should skip approval when configured', async () => {
      configureFileService({ requireApproval: false });

      await writeFile({
        path: 'no-approval.txt',
        content: 'content',
      });

      const content = await fs.readFile(join(tempDir, 'no-approval.txt'), 'utf-8');
      expect(content).toBe('content');

      testFiles.push(join(tempDir, 'no-approval.txt'));
    });
  });

  describe('diff generation', () => {
    it('should generate unified diff format', async () => {
      await createTempFile('Line 1\nLine 2\nLine 3');

      const diff = await generateDiff({
        path: 'test.txt',
        oldString: 'Line 2',
        newString: 'Modified Line 2',
      });

      expect(diff.diff).toContain('--- a/test.txt');
      expect(diff.diff).toContain('+++ b/test.txt');
    });

    it('should count additions and deletions', async () => {
      await createTempFile('A\nB\nC');

      const diff = await generateDiff({
        path: 'test.txt',
        oldString: 'B',
        newString: 'B1\nB2',
      });

      expect(diff.additions).toBeGreaterThan(0);
      expect(diff.deletions).toBeGreaterThan(0);
      expect(diff.changes).toBe(diff.additions + diff.deletions);
    });

    it('should detect new files', async () => {
      const diff = await generateDiff({
        path: 'new-file.txt',
        oldString: '',
        newString: 'new content',
      });

      expect(diff.isNewFile).toBe(true);
    });

    it('should detect existing files', async () => {
      await createTempFile('existing content');

      const diff = await generateDiff({
        path: 'test.txt',
        oldString: 'existing',
        newString: 'modified',
      });

      expect(diff.isNewFile).toBe(false);
    });
  });

  describe('configuration', () => {
    it('should respect requireApproval setting', () => {
      configureFileService({ requireApproval: false });
      let config = getFileServiceConfig();
      expect(config.requireApproval).toBe(false);

      configureFileService({ requireApproval: true });
      config = getFileServiceConfig();
      expect(config.requireApproval).toBe(true);
    });
  });
});
