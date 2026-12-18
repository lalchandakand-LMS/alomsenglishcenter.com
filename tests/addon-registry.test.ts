import test from 'node:test';
import assert from 'node:assert/strict';
import { TrustedAddonRegistry, validateAddonManifest } from '../server/services/addonRegistry.js';
import type { AddonAdapter, AddonManifest } from '../server/services/addonTypes.js';

function manifest(id: string, dependencies: AddonManifest['dependencies'] = []): AddonManifest {
  return {
    manifestVersion: 1, id, name: id, description: 'Test addon', version: '1.0.0',
    publisher: 'AEC test publisher',
    compatibility: { minLmsVersion: '3.0.0' },
    platforms: ['server', 'web', 'android'],
    dependencies,
    capabilities: [{ id: `${id}.capability`, title: 'Test capability', platforms: ['server'] }],
    configSchema: [{ key: 'endpoint', type: 'url', label: 'Provider endpoint', required: true }],
    permissions: [],
  };
}

function adapter(value: AddonManifest): AddonAdapter {
  return {
    manifest: value,
    async validateConfiguration(input) { return input as Record<string, string>; },
    async testConnection() { return { ok: true, checkedAt: new Date(0).toISOString(), message: 'Connection successful.' }; },
  };
}

test('manifest validator accepts a well-formed provider-neutral addon manifest', () => {
  const result = validateAddonManifest(manifest('aec.sample-addon'));
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('manifest validator rejects unknown permissions and duplicate capability IDs', () => {
  const value = manifest('aec.invalid-addon');
  value.permissions = ['admin.superuser'];
  value.capabilities.push({ ...value.capabilities[0], title: 'Duplicate capability' });
  const result = validateAddonManifest(value);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('Unknown or unsupported permission')));
  assert.ok(result.errors.some((error) => error.includes('Capability IDs')));
});

test('trusted registry rejects duplicate addon IDs and untrusted runtime entries', () => {
  const first = adapter(manifest('aec.registry-addon'));
  const registry = new TrustedAddonRegistry([first]);
  assert.throws(() => registry.register(adapter(manifest('aec.registry-addon'))), /Duplicate addon registration/);
  assert.ok(registry.get('aec.registry-addon'));
  assert.equal(registry.get('unknown.addon'), undefined);
});

test('dependency graph rejects missing required dependencies', () => {
  const registry = new TrustedAddonRegistry([
    adapter(manifest('aec.consumer', [{ addonId: 'aec.provider', versionRange: '^1.0.0' }])),
  ]);
  assert.match(registry.validateDependencyGraph(['aec.consumer']).join(' '), /Required dependency/);
});

test('dependency graph accepts a complete acyclic dependency plan', () => {
  const registry = new TrustedAddonRegistry([
    adapter(manifest('aec.consumer', [{ addonId: 'aec.provider', versionRange: '^1.0.0' }])),
    adapter(manifest('aec.provider')),
  ]);
  assert.deepEqual(registry.validateDependencyGraph(['aec.consumer', 'aec.provider']), []);
});

test('dependency graph detects cycles', () => {
  const registry = new TrustedAddonRegistry([
    adapter(manifest('aec.alpha', [{ addonId: 'aec.beta', versionRange: '^1.0.0' }])),
    adapter(manifest('aec.beta', [{ addonId: 'aec.alpha', versionRange: '^1.0.0' }])),
  ]);
  assert.match(registry.validateDependencyGraph(['aec.alpha', 'aec.beta']).join(' '), /cycle/i);
});
