import { Router, type Response } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { getSiteSettings } from './catalog.js';
import { requireAdminPin } from '../middleware/adminPin.js';
import { requireEmployeePermission } from './employees.js';
import type { SiteSettings } from '../../src/types/lms.js';

export const marketingAdminRouter = Router();
export const marketingEmployeeRouter = Router();

type CampaignStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'completed';
type CampaignPlatform = 'facebook' | 'instagram' | 'google' | 'website' | 'youtube' | 'other';
interface MarketingCampaign {
  id: string;
  title: string;
  platform: CampaignPlatform;
  objective: string;
  content: string;
  startDate: string;
  endDate: string;
  requestedBudgetBdt: number;
  approvedBudgetBdt: number;
  status: CampaignStatus;
  adminNote: string;
  createdBy: string;
  createdByEmail: string;
  updatedAt: string;
}
type SafeCategorySeo = {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  active: boolean;
  seoTitle: string;
  seoDescription: string;
  seoImageUrl: string;
  seoRobots: 'index, follow' | 'noindex, nofollow';
};
type SafeSeo = {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  canonicalUrl: string;
  ogImageUrl: string;
  landingPageSeo: NonNullable<SiteSettings['landingPageSeo']>;
  categories: SafeCategorySeo[];
};
const LANDING_KEYS = ['landing-class', 'landing-ssc', 'landing-hsc', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'landing-teachers'] as const;
const PLATFORM_VALUES: CampaignPlatform[] = ['facebook', 'instagram', 'google', 'website', 'youtube', 'other'];

function safeSeo(settings: SiteSettings): SafeSeo {
  return {
    siteTitle: settings.seoMeta?.siteTitle || '',
    metaDescription: settings.seoMeta?.metaDescription || '',
    metaKeywords: settings.seoMeta?.metaKeywords || '',
    canonicalUrl: settings.seoMeta?.canonicalUrl || '',
    ogImageUrl: settings.seoMeta?.ogImageUrl || '',
    landingPageSeo: settings.landingPageSeo || {},
    categories: (settings.categories || []).map((category) => ({
      id: category.id,
      slug: category.slug,
      nameBn: category.nameBn,
      nameEn: category.nameEn,
      active: category.active !== false,
      seoTitle: category.seoTitle || '',
      seoDescription: category.seoDescription || '',
      seoImageUrl: category.seoImageUrl || '',
      seoRobots: category.seoRobots || 'index, follow',
    })),
  };
}
function validPublicUrl(value: unknown, allowRelative: boolean): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return null;
    if (!allowRelative && !['alomsenglishcenter.com', 'www.alomsenglishcenter.com'].includes(url.hostname.toLowerCase())) return null;
    return url.href;
  } catch { return null; }
}
function cleanSeo(input: unknown, current: SafeSeo): SafeSeo | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const allowed = ['siteTitle', 'metaDescription', 'metaKeywords', 'canonicalUrl', 'ogImageUrl', 'landingPageSeo', 'categories'];
  if (Object.keys(body).some((key) => !allowed.includes(key))) return null;
  const siteTitle = String(body.siteTitle ?? current.siteTitle).trim();
  const metaDescription = String(body.metaDescription ?? current.metaDescription).trim();
  const metaKeywords = String(body.metaKeywords ?? current.metaKeywords).trim();
  const canonicalUrl = validPublicUrl(body.canonicalUrl ?? current.canonicalUrl, false);
  const ogImageUrl = validPublicUrl(body.ogImageUrl ?? current.ogImageUrl, true);
  if (siteTitle.length > 120 || metaDescription.length > 320 || metaKeywords.length > 500 || canonicalUrl === null || ogImageUrl === null) return null;
  const incomingPages = body.landingPageSeo === undefined ? current.landingPageSeo : body.landingPageSeo;
  if (!incomingPages || typeof incomingPages !== 'object' || Array.isArray(incomingPages)) return null;
  const landingPageSeo: Record<string, { title?: string; description?: string; canonicalUrl?: string; ogImageUrl?: string; robots?: 'index, follow' | 'noindex, nofollow'; targetQueries?: string }> = { ...current.landingPageSeo };
  for (const [key, raw] of Object.entries(incomingPages)) {
    if (!(LANDING_KEYS as readonly string[]).includes(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const page = raw as Record<string, unknown>;
    if (Object.keys(page).some((field) => !['title', 'description', 'canonicalUrl', 'ogImageUrl', 'robots', 'targetQueries'].includes(field))) return null;
    const title = String(page.title ?? '').trim();
    const description = String(page.description ?? '').trim();
    const pageCanonical = validPublicUrl(page.canonicalUrl ?? '', false);
    const pageImage = validPublicUrl(page.ogImageUrl ?? '', true);
    const robots = page.robots === undefined ? undefined : page.robots as 'index, follow' | 'noindex, nofollow';
    const targetQueries = String(page.targetQueries ?? '').trim();
    if (title.length > 120 || description.length > 320 || targetQueries.length > 500 || pageCanonical === null || pageImage === null ||
        (robots !== undefined && robots !== 'index, follow' && robots !== 'noindex, nofollow')) return null;
    landingPageSeo[key] = {
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(pageCanonical ? { canonicalUrl: pageCanonical } : {}),
      ...(pageImage ? { ogImageUrl: pageImage } : {}),
      ...(robots ? { robots } : {}),
      ...(targetQueries ? { targetQueries } : {}),
    };
  }
  const incomingCategories = body.categories === undefined
    ? current.categories.map((item) => ({ id: item.id, seoTitle: item.seoTitle, seoDescription: item.seoDescription, seoImageUrl: item.seoImageUrl, seoRobots: item.seoRobots }))
    : body.categories;
  if (!Array.isArray(incomingCategories) || incomingCategories.length > 100) return null;
  const existingCategories = new Map(current.categories.map((category) => [category.id, category]));
  const categories: SafeCategorySeo[] = [];
  for (const raw of incomingCategories) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    if (Object.keys(item).some((field) => !['id', 'slug', 'nameBn', 'nameEn', 'active', 'seoTitle', 'seoDescription', 'seoImageUrl', 'seoRobots'].includes(field))) return null;
    const id = typeof item.id === 'string' ? item.id : '';
    const existing = existingCategories.get(id);
    if (!existing) return null;
    if ((item.slug !== undefined && item.slug !== existing.slug) ||
        (item.nameBn !== undefined && item.nameBn !== existing.nameBn) ||
        (item.nameEn !== undefined && item.nameEn !== existing.nameEn) ||
        (item.active !== undefined && item.active !== existing.active)) return null;
    const seoTitle = String(item.seoTitle ?? '').trim();
    const seoDescription = String(item.seoDescription ?? '').trim();
    const seoImageUrl = validPublicUrl(item.seoImageUrl ?? '', true);
    const seoRobots = item.seoRobots === undefined ? 'index, follow' : item.seoRobots;
    if (seoTitle.length > 120 || seoDescription.length > 320 || seoImageUrl === null ||
        (seoRobots !== 'index, follow' && seoRobots !== 'noindex, nofollow')) return null;
    categories.push({ ...existing, seoTitle, seoDescription, seoImageUrl, seoRobots });
  }
  return { siteTitle, metaDescription, metaKeywords, canonicalUrl, ogImageUrl, landingPageSeo: landingPageSeo as SafeSeo['landingPageSeo'], categories };
}
async function saveSettings(mutator: (current: SiteSettings) => SiteSettings, actor: AuthenticatedRequest['user'], action: string) {
  const db = getDb();
  const now = new Date().toISOString();
  await db.transaction(async (tx) => {
    const row = await tx.get<{ setting_json: string }>("SELECT setting_json FROM site_settings WHERE setting_key = 'main'");
    if (!row?.setting_json) throw new Error('Website settings are unavailable.');
    const current = JSON.parse(String(row.setting_json)) as SiteSettings;
    const updated = mutator(current);
    await tx.run("UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'", [JSON.stringify(updated), now]);
    await tx.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), actor?.email || '', actor?.role || 'unknown', action, 'Marketing workspace update', now]
    );
  });
}
function mapCampaign(value: unknown): MarketingCampaign[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is MarketingCampaign => Boolean(item && typeof item === 'object' && typeof (item as MarketingCampaign).id === 'string'));
}
async function responseData(req: AuthenticatedRequest, res: Response) {
  const settings = await getSiteSettings();
  let campaigns = mapCampaign((settings as SiteSettings & { marketingCampaigns?: unknown }).marketingCampaigns);
  if (req.user?.role === 'employee') campaigns = campaigns.filter((item) => item.createdBy === req.user!.uid);
  res.setHeader('Cache-Control', 'no-store');
  const fullSeo = safeSeo(settings);
  // Marketing employees may edit category SEO only; do not disclose global or
  // landing-page SEO configuration in the employee API response.
  const seo = req.user?.role === 'employee'
    ? { siteTitle: '', metaDescription: '', metaKeywords: '', canonicalUrl: '', ogImageUrl: '', landingPageSeo: {}, categories: fullSeo.categories }
    : fullSeo;
  res.json({ seo, campaigns });
}
async function employeeCampaignData(req: AuthenticatedRequest, res: Response) {
  const settings = await getSiteSettings();
  const campaigns = mapCampaign(settings.marketingCampaigns).filter((item) => item.createdBy === req.user!.uid);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ campaigns });
}
async function saveSeo(req: AuthenticatedRequest, res: Response) {
  const settings = await getSiteSettings();
  const next = cleanSeo(req.body, safeSeo(settings));
  if (!next) { res.status(400).json({ error: 'Invalid SEO fields. Only public SEO metadata and landing-page SEO fields can be changed.' }); return; }
  try {
    await saveSettings((current) => ({
      ...current,
      seoMeta: { ...current.seoMeta!, siteTitle: next.siteTitle, metaDescription: next.metaDescription, metaKeywords: next.metaKeywords, canonicalUrl: next.canonicalUrl, ogImageUrl: next.ogImageUrl },
      landingPageSeo: next.landingPageSeo,
      categories: (current.categories || []).map((category) => {
        const seo = next.categories.find((item) => item.id === category.id);
        if (!seo) return category;
        return {
          ...category,
          seoTitle: seo.seoTitle || undefined,
          seoDescription: seo.seoDescription || undefined,
          seoImageUrl: seo.seoImageUrl || undefined,
          seoRobots: seo.seoRobots,
        };
      }),
    }), req.user, 'marketing_seo_updated');
    await responseData(req, res);
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'SEO settings could not be saved.' }); }
}
async function saveEmployeeCategorySeo(req: AuthenticatedRequest, res: Response) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body as Record<string, unknown>).some((key) => key !== 'categories')) {
    res.status(400).json({ error: 'Marketing employees may update course category SEO fields only.' });
    return;
  }
  const settings = await getSiteSettings();
  const next = cleanSeo({ categories: (body as Record<string, unknown>).categories }, safeSeo(settings));
  if (!next) { res.status(400).json({ error: 'Invalid course category SEO fields.' }); return; }
  try {
    await saveSettings((current) => ({
      ...current,
      categories: (current.categories || []).map((category) => {
        const seo = next.categories.find((item) => item.id === category.id);
        if (!seo) return category;
        return {
          ...category,
          seoTitle: seo.seoTitle || undefined,
          seoDescription: seo.seoDescription || undefined,
          seoImageUrl: seo.seoImageUrl || undefined,
          seoRobots: seo.seoRobots,
        };
      }),
    }), req.user, 'marketing_category_seo_updated');
    await responseData(req, res);
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Category SEO settings could not be saved.' }); }
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validCampaignInput(body: Record<string, unknown>) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const platform = body.platform as CampaignPlatform;
  const startDate = String(body.startDate || '');
  const endDate = String(body.endDate || '');
  const budget = Number(body.requestedBudgetBdt || 0);
  if (title.length < 3 || title.length > 120 || objective.length > 500 || content.length > 10000 ||
      !PLATFORM_VALUES.includes(platform) || !isValidCalendarDate(startDate) ||
      !isValidCalendarDate(endDate) || endDate < startDate ||
      !Number.isFinite(budget) || budget < 0 || budget > 100000000) return null;
  return { title, objective, content, platform, startDate, endDate, requestedBudgetBdt: Math.round(budget) };
}
async function createCampaign(req: AuthenticatedRequest, res: Response, isAdmin: boolean) {
  const body = (req.body || {}) as Record<string, unknown>;
  const clean = validCampaignInput(body);
  if (!clean) { res.status(400).json({ error: 'Provide a valid campaign title, platform, dates and proposed budget.' }); return; }
  try {
    const now = new Date().toISOString();
    const campaign: MarketingCampaign = {
      id: 'mkt-' + crypto.randomUUID(), ...clean, approvedBudgetBdt: 0,
      status: body.submitForApproval === true ? 'pending_approval' : 'draft',
      adminNote: '', createdBy: req.user!.uid, createdByEmail: req.user!.email, updatedAt: now,
    };
    await saveSettings((current) => ({
      ...current,
      marketingCampaigns: [...mapCampaign((current as SiteSettings & { marketingCampaigns?: unknown }).marketingCampaigns), campaign],
    } as SiteSettings), req.user, 'marketing_campaign_created');
    res.status(201).json({ campaign, externalPublishingEnabled: false, note: isAdmin ? 'Campaign saved. External publishing is not connected.' : 'Campaign saved for Admin review. External publishing is not connected.' });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Campaign could not be saved.' }); }
}
async function updateCampaign(req: AuthenticatedRequest, res: Response, isAdmin: boolean) {
  const id = String(req.params.id || '');
  const body = (req.body || {}) as Record<string, unknown>;
  try {
    let updated: MarketingCampaign | undefined;
    let failure = '';
    await saveSettings((current) => {
      const campaigns = mapCampaign((current as SiteSettings & { marketingCampaigns?: unknown }).marketingCampaigns);
      const index = campaigns.findIndex((item) => item.id === id);
      if (index < 0) { failure = 'Campaign not found.'; return current; }
      const existing = campaigns[index];
      if (!isAdmin && existing.createdBy !== req.user!.uid) { failure = 'You can only manage campaigns you created.'; return current; }
      if (isAdmin) {
        const allowedStatus: CampaignStatus[] = ['draft', 'approved', 'rejected', 'completed', 'pending_approval'];
        const status = body.status === undefined ? existing.status : body.status as CampaignStatus;
        const approvedBudget = body.approvedBudgetBdt === undefined ? existing.approvedBudgetBdt : Number(body.approvedBudgetBdt);
        if (!allowedStatus.includes(status) || !Number.isFinite(approvedBudget) || approvedBudget < 0 || approvedBudget > existing.requestedBudgetBdt) { failure = 'Invalid approval status or budget.'; return current; }
        updated = { ...existing, status, approvedBudgetBdt: Math.round(approvedBudget), adminNote: String(body.adminNote ?? existing.adminNote).slice(0, 1000), updatedAt: new Date().toISOString() };
      } else {
        if (existing.status !== 'draft' && existing.status !== 'rejected') { failure = 'Campaign cannot be edited after it has been submitted for Admin review.'; return current; }
        if (body.status !== undefined && body.status !== 'draft' && body.status !== 'pending_approval') { failure = 'Marketing staff cannot approve campaigns or set approved budgets.'; return current; }
        if (body.approvedBudgetBdt !== undefined || body.adminNote !== undefined) { failure = 'Admin-only campaign approval fields cannot be changed.'; return current; }
        const clean = validCampaignInput({ ...existing, ...body });
        if (!clean) { failure = 'Invalid campaign fields.'; return current; }
        updated = { ...existing, ...clean, status: (body.status as CampaignStatus | undefined) || existing.status, updatedAt: new Date().toISOString() };
      }
      campaigns[index] = updated;
      return { ...current, marketingCampaigns: campaigns } as SiteSettings;
    }, req.user, isAdmin ? 'marketing_campaign_reviewed' : 'marketing_campaign_updated');
    if (failure) { res.status(failure === 'Campaign not found.' ? 404 : 403).json({ error: failure }); return; }
    res.json({ campaign: updated });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Campaign could not be updated.' }); }
}

marketingAdminRouter.use(requireRole('admin'), requireAdminPin);
marketingAdminRouter.get('/', responseData);
marketingAdminRouter.put('/seo', saveSeo);
marketingAdminRouter.post('/campaigns', (req, res) => createCampaign(req, res, true));
marketingAdminRouter.patch('/campaigns/:id', (req, res) => updateCampaign(req, res, true));

marketingEmployeeRouter.get('/employee/marketing', requireRole('employee'), requireEmployeePermission('seo.manage'), responseData);
marketingEmployeeRouter.get('/employee/marketing/campaigns', requireRole('employee'), requireEmployeePermission('marketing.promote'), employeeCampaignData);
marketingEmployeeRouter.put('/employee/marketing/seo', requireRole('employee'), requireEmployeePermission('seo.manage'), saveEmployeeCategorySeo);
marketingEmployeeRouter.post('/employee/marketing/campaigns', requireRole('employee'), requireEmployeePermission('marketing.promote'), (req, res) => createCampaign(req, res, false));
marketingEmployeeRouter.patch('/employee/marketing/campaigns/:id', requireRole('employee'), requireEmployeePermission('marketing.promote'), (req, res) => updateCampaign(req, res, false));
