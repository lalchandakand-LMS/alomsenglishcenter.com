/**
 * Stable, provider-neutral contract for optional LMS addons.
 *
 * Addon packages are trusted, versioned server-side integrations. Never load
 * executable addon code from a provider URL or evaluate uploaded JavaScript.
 */

export type AddonLifecycleState =
  | 'installed'
  | 'configured'
  | 'tested'
  | 'enabled'
  | 'degraded'
  | 'disabled';

export type AddonTestStatus = 'never' | 'passed' | 'failed';

export type AddonPlatform = 'server' | 'web' | 'android';

export interface AddonDependency {
  addonId: string;
  /** Semver range understood by the server-side compatibility resolver. */
  versionRange: string;
  optional?: boolean;
}

export interface AddonCapability {
  /** Stable namespaced capability, e.g. live-class.provider.sfu. */
  id: string;
  title: string;
  platforms: AddonPlatform[];
  /** Descriptive only; server routes must still enforce authorization. */
  requiredPermissions?: string[];
}

export type AddonConfigField =
  | { key: string; type: 'text' | 'url'; label: string; required?: boolean; secret?: false; maxLength?: number }
  | { key: string; type: 'secret'; label: string; required?: boolean; secret: true; maxLength?: number }
  | { key: string; type: 'boolean'; label: string; required?: boolean; defaultValue?: boolean }
  | { key: string; type: 'select'; label: string; required?: boolean; options: Array<{ label: string; value: string }> };

export interface AddonManifest {
  manifestVersion: 1;
  id: string;
  name: string;
  description: string;
  version: string;
  publisher: string;
  /** Minimum/maximum compatible LMS release versions. */
  compatibility: { minLmsVersion: string; maxLmsVersion?: string };
  platforms: AddonPlatform[];
  dependencies: AddonDependency[];
  capabilities: AddonCapability[];
  configSchema: AddonConfigField[];
  /** Namespaced permission declarations; no implicit Admin or user grants. */
  permissions: string[];
}

export interface AddonSafeStatus {
  addonId: string;
  lifecycleState: AddonLifecycleState;
  testStatus: AddonTestStatus;
  configured: boolean;
  secretPresent: boolean;
  enabled: boolean;
  lastTestAt: string | null;
  safeErrorSummary: string;
  capabilities: AddonCapability[];
}

export interface AddonTestResult {
  ok: boolean;
  checkedAt: string;
  /** Safe, user-facing message. Must not contain credentials or raw provider responses. */
  message: string;
  /** Optional sanitized facts such as region or provider-reported capacity. */
  details?: Record<string, string | number | boolean>;
}

export interface AddonAdapterContext {
  addonId: string;
  /** Decrypted credentials are server-only and must never be logged or returned. */
  credentials: Readonly<Record<string, string>>;
  signal: AbortSignal;
}

export interface AddonAdapter {
  readonly manifest: AddonManifest;
  validateConfiguration(input: unknown): Promise<Record<string, string>>;
  testConnection(context: AddonAdapterContext): Promise<AddonTestResult>;
  healthCheck?(context: AddonAdapterContext): Promise<AddonTestResult>;
  /** Called before disable/uninstall; must not delete LMS-owned business records. */
  canDisable?(context: AddonAdapterContext): Promise<{ allowed: boolean; reason?: string }>;
}

/** Registry is an explicit allowlist of compiled/trusted adapters, never dynamic remote code. */
export interface AddonAdapterRegistry {
  get(addonId: string): AddonAdapter | undefined;
  list(): AddonManifest[];
}
