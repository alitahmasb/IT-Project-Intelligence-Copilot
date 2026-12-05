import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessScope, canReviewProjectProposals } from '../src/server/policy.ts';
import { resolveAiProvider, validateVectorDimensions } from '../src/server/aiProvider.ts';
import type { DbUser } from '../src/db/users.ts';

function makeUser(overrides: Partial<DbUser>): DbUser {
  return {
    uid: 'u-default',
    email: 'member@example.com',
    displayName: 'Test Member',
    role: 'ProjectMember',
    department: 'Core Banking',
    createdAt: new Date(),
    ...overrides,
  };
}

test('SEC-004: canAccessScope fails closed when actor is missing', () => {
  assert.equal(
    canAccessScope({
      actor: undefined,
      resourceScope: 'Project',
      resourceOwnerUid: 'u-1',
      resourceDepartment: 'Core Banking',
      isProjectMember: true,
    }),
    false
  );
});

test('SEC-004: SystemAdmin does NOT implicitly access confidential Project, Department, or Organization scopes', () => {
  const sysAdmin = makeUser({ uid: 'u-admin', role: 'SystemAdmin', department: 'IT Ops' });

  assert.equal(
    canAccessScope({
      actor: sysAdmin,
      resourceScope: 'Project',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'Core Banking',
      isProjectMember: false,
    }),
    false
  );

  assert.equal(
    canAccessScope({
      actor: sysAdmin,
      resourceScope: 'Department',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'IT Ops',
      isProjectMember: false,
    }),
    false
  );

  assert.equal(
    canAccessScope({
      actor: sysAdmin,
      resourceScope: 'Organization',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'IT Ops',
      isProjectMember: false,
    }),
    false
  );

  assert.equal(
    canAccessScope({
      actor: sysAdmin,
      resourceScope: 'System',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'IT Ops',
      isProjectMember: false,
    }),
    true
  );
});

test('SEC-004: Project scope strictly requires explicit project membership or ownership (even for Executive)', () => {
  const exec = makeUser({ uid: 'u-exec', role: 'Executive', department: 'Core Banking' });
  assert.equal(
    canAccessScope({
      actor: exec,
      resourceScope: 'Project',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'Core Banking',
      isProjectMember: false,
    }),
    false
  );

  assert.equal(
    canAccessScope({
      actor: exec,
      resourceScope: 'Project',
      resourceOwnerUid: 'u-owner',
      resourceDepartment: 'Core Banking',
      isProjectMember: true,
    }),
    true
  );
});

test('Expert proposal review gate blocks least-privilege ProjectMember and SystemAdmin', () => {
  const member = makeUser({ uid: 'u-m', role: 'ProjectMember', email: 'regular@bank.local' });
  const sysAdmin = makeUser({ uid: 'u-sa', role: 'SystemAdmin', email: 'sysadmin@bank.local' });
  const pm = makeUser({ uid: 'u-pm', role: 'ProjectManager', email: 'pm@bank.local' });

  assert.equal(canReviewProjectProposals(member), false);
  assert.equal(canReviewProjectProposals(sysAdmin), false);
  assert.equal(canReviewProjectProposals(pm), true);
});

test('ARC-012-01: resolveAiProvider defaults to local Ollama (qwen3.5:4b / qwen3-embedding:0.6b 1024d) without Gemini key', () => {
  const provider = resolveAiProvider({ AI_PROVIDER: '', GEMINI_API_KEY: '' });
  const profile = provider.getProfile();
  assert.equal(profile.provider, 'ollama');
  assert.equal(profile.generationModel, 'qwen3.5:4b');
  assert.equal(profile.embeddingModel, 'qwen3-embedding:0.6b');
  assert.equal(profile.embeddingDimensions, 1024);
  assert.equal(profile.offlineCapable, true);

  const forcedOllama = resolveAiProvider({ AI_PROVIDER: 'ollama', GEMINI_API_KEY: 'dummy-preview-key' });
  assert.equal(forcedOllama.getProfile().provider, 'ollama');
});

test('ARC-012-01: validateVectorDimensions rejects mismatched vector sizes', () => {
  assert.throws(
    () => validateVectorDimensions(new Array(768).fill(0.1), 1024, 'qwen3-embedding:0.6b'),
    /Incompatible embedding dimensions/
  );
  const ok = validateVectorDimensions(new Array(1024).fill(0.25), 1024, 'qwen3-embedding:0.6b');
  assert.equal(ok.length, 1024);
});
