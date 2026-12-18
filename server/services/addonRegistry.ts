import type { AddonAdapter, AddonManifest, AddonPlatform } from './addonTypes.js';

const ID_PATTERN = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SUPPORTED_PLATFORMS = new Set<AddonPlatform>(['server', 'web', 'android']);
const ALLOWED_PERMISSIONS = new Set([
  'live_classes.read', 'live_classes.manage',
  'payments.read', 'payments.manage',
  'students.read', 'students.manage',
  'courses.read', 'courses.manage',
  'attendance.read', 'attendance.manage',
  'marketing.read', 'marketing.manage',
  'notifications.send',
  'storage.read', 'storage.write',
  'reports.read',
]);

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/** Validate untrusted manifest data before it reaches the trusted adapter registry. */
export function validateAddonManifest(value: unknown): ManifestValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, errors: ['Manifest must be a JSON object.'], warnings };
  }
  const manifest = value as Partial<AddonManifest>;
  if (manifest.manifestVersion !== 1) errors.push('Unsupported manifest version.');
  if (typeof manifest.id !== 'string' || !ID_PATTERN.test(manifest.id) || manifest.id.length > 96) {
    errors.push('Addon ID must be a lowercase, namespaced identifier.');
  }
  if (typeof manifest.name !== 'string' || !manifest.name.trim() || manifest.name.length > 120) errors.push('Addon name is required and must be at most 120 characters.');
  if (typeof manifest.description !== 'string' || manifest.description.length > 2000) errors.push('Addon description must be at most 2000 characters.');
  if (typeof manifest.publisher !== 'string' || !manifest.publisher.trim() || manifest.publisher.length > 120) errors.push('Publisher identity is required.');
  if (typeof manifest.version !== 'string' || !VERSION_PATTERN.test(manifest.version)) errors.push('Addon version must be valid semantic version syntax.');
  if (!manifest.compatibility || typeof manifest.compatibility.minLmsVersion !== 'string' || !VERSION_PATTERN.test(manifest.compatibility.minLmsVersion)) {
    errors.push('A valid minimum LMS compatibility version is required.');
  }
  if (manifest.compatibility?.maxLmsVersion && !VERSION_PATTERN.test(manifest.compatibility.maxLmsVersion)) errors.push('Maximum LMS compatibility version is invalid.');
  if (!Array.isArray(manifest.platforms) || manifest.platforms.length === 0 || manifest.platforms.some((p) => !SUPPORTED_PLATFORMS.has(p))) errors.push('At least one supported platform must be declared.');
  if (!Array.isArray(manifest.dependencies)) errors.push('Dependencies must be an array.');
  if (!Array.isArray(manifest.capabilities)) errors.push('Capabilities must be an array.');
  if (!Array.isArray(manifest.configSchema)) errors.push('Configuration schema must be an array.');
  if (!Array.isArray(manifest.permissions)) errors.push('Permissions must be an array.');
  const permissions = Array.isArray(manifest.permissions) ? manifest.permissions : [];
  for (const permission of permissions) {
    if (typeof permission !== 'string' || !ALLOWED_PERMISSIONS.has(permission)) errors.push(`Unknown or unsupported permission: ${String(permission).slice(0, 100)}`);
  }
  if (new Set(permissions).size !== permissions.length) errors.push('Duplicate permission declarations are not allowed.');
  const capabilities = Array.isArray(manifest.capabilities) ? manifest.capabilities : [];
  const capabilityIds = capabilities.map((item) => item?.id);
  if (capabilityIds.some((id) => typeof id !== 'string' || !ID_PATTERN.test(id)) || new Set(capabilityIds).size !== capabilityIds.length) {
    errors.push('Capability IDs must be valid, unique namespaced identifiers.');
  }
  for (const capability of capabilities) {
    if (!capability || typeof capability.title !== 'string' || !Array.isArray(capability.platforms)
      || capability.platforms.length === 0 || capability.platforms.some((p) => !SUPPORTED_PLATFORMS.has(p))) {
      errors.push('Each capability requires a title and supported platform declarations.');
      break;
    }
    for (const permission of capability.requiredPermissions || []) {
      if (!permissions.includes(permission)) errors.push(`Capability ${capability.id} requires undeclared permission ${permission}.`);
    }
  }
  const dependencies = Array.isArray(manifest.dependencies) ? manifest.dependencies : [];
  const dependencyIds = dependencies.map((dependency) => dependency?.addonId);
  if (dependencyIds.some((id) => typeof id !== 'string' || !ID_PATTERN.test(id)) || new Set(dependencyIds).size !== dependencyIds.length) {
    errors.push('Dependency addon IDs must be valid and unique.');
  }
  for (const dependency of dependencies) {
    if (!dependency || typeof dependency.versionRange !== 'string' || dependency.versionRange.length > 100) errors.push('Every dependency requires a bounded version range.');
    if (dependency?.addonId === manifest.id) errors.push('An addon cannot depend on itself.');
  }
  const fields = Array.isArray(manifest.configSchema) ? manifest.configSchema : [];
  const fieldKeys = fields.map((field) => field?.key);
  if (fieldKeys.some((key) => typeof key !== 'string' || !/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key)) || new Set(fieldKeys).size !== fieldKeys.length) {
    errors.push('Configuration keys must be valid and unique.');
  }
  for (const field of fields) {
    if (!field || typeof field.label !== 'string' || !field.label.trim()) errors.push('Every configuration field requires a label.');
    if (field?.type === 'secret' && field.secret !== true) errors.push('Secret fields must explicitly declare secret: true.');
    if (field?.type === 'select' && (!Array.isArray(field.options) || field.options.length === 0)) errors.push('Select fields require at least one option.');
  }
  if (manifest.compatibility?.maxLmsVersion && manifest.compatibility.minLmsVersion
    && compareSemver(manifest.compatibility.minLmsVersion, manifest.compatibility.maxLmsVersion) > 0) {
    errors.push('Minimum LMS version cannot exceed maximum LMS version.');
  }
  if (permissions.length === 0) warnings.push('Addon requests no LMS permissions; verify that its declared capabilities need none.');
  return { valid: errors.length === 0, errors: [...new Set(errors)], warnings };
}

function parseSemver(version: string): [number, number, number] {
  const match = VERSION_PATTERN.exec(version);
  if (!match) throw new Error('Invalid semantic version.');
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Registry accepts only explicitly compiled adapters; no runtime code loading. */
export class TrustedAddonRegistry {
  private readonly adapters = new Map<string, AddonAdapter>();

  constructor(adapters: AddonAdapter[] = []) {
    for (const adapter of adapters) this.register(adapter);
  }

  register(adapter: AddonAdapter): void {
    const validation = validateAddonManifest(adapter.manifest);
    if (!validation.valid) throw new Error(`Rejected addon ${adapter.manifest?.id || '(unknown)'}: ${validation.errors.join('; ')}`);
    if (this.adapters.has(adapter.manifest.id)) throw new Error(`Duplicate addon registration: ${adapter.manifest.id}`);
    this.adapters.set(adapter.manifest.id, adapter);
  }

  get(addonId: string): AddonAdapter | undefined {
    return this.adapters.get(addonId);
  }

  list(): AddonManifest[] {
    return [...this.adapters.values()].map((adapter) => structuredClone(adapter.manifest));
  }

  /** Detect missing required dependencies and cycles before any install/update mutation. */
  validateDependencyGraph(addonIds: string[]): string[] {
    const errors: string[] = [];
    const requested = new Set(addonIds);
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string) => {
      if (visiting.has(id)) { errors.push(`Dependency cycle detected at ${id}.`); return; }
      if (visited.has(id)) return;
      const adapter = this.adapters.get(id);
      if (!adapter) { errors.push(`Addon ${id} is not in the trusted registry.`); return; }
      visiting.add(id);
      for (const dependency of adapter.manifest.dependencies) {
        if (dependency.optional) continue;
        if (!requested.has(dependency.addonId)) {
          errors.push(`Required dependency ${dependency.addonId} for ${id} is not included in the install plan.`);
          continue;
        }
        visit(dependency.addonId);
      }
      visiting.delete(id);
      visited.add(id);
    };
    for (const id of requested) visit(id);
    return [...new Set(errors)];
  }
}
