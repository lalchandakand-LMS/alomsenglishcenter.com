import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

test('Media Library UI wires upload, compression, replacement, metadata, usage protection and bulk delete', () => {
  const media = read('src/components/AdminMediaLibraryTab.tsx');
  assert.match(media, /accept="image\/png,image\/jpeg,image\/webp" multiple/);
  assert.match(media, /onDrop=\{\(event\) => \{ event\.preventDefault\(\); setDragOver\(false\)/);
  assert.match(media, /if \(!\/\^image\\\/\(png\|jpeg\|webp\)\$\/i\.test\(file\.type\)\)/);
  assert.match(media, /file\.size > 20 \* 1024 \* 1024/);
  assert.match(media, /makeUploadDataUrl\(file\)/);
  assert.match(media, /apiClient\.uploadMedia\(\{ dataUrl, filename:/);
  assert.match(media, /apiClient\.replaceMedia\(filenameOf\(asset\), dataUrl\)/);
  assert.match(media, /apiClient\.updateMedia\(filenameOf\(activeAsset\), \{ name: editName\.trim\(\), folder: editFolder, altText \}\)/);
  assert.match(media, /if \(asset\.usedIn\?\.length\)/);
  assert.match(media, /confirmAction\(/);
  assert.match(media, /selected\.includes\(asset\.id\) && !asset\.usedIn\?\.length/);
  assert.match(media, /apiClient\.deleteMedia\(filenameOf\(asset\)\)/);
  assert.match(media, /aria-label="Upload destination folder"/);
  assert.match(media, /Copy URL/);
  assert.match(media, /Rename \/ Move/);
});

test('Carousel Studio UI wires slide CRUD, reorder, responsive preview, bilingual editing and scheduling', () => {
  const slider = read('src/components/AdminCarouselStudio.tsx');
  assert.match(slider, /data-testid="admin-carousel-live-studio"/);
  assert.match(slider, /onClick=\{addSlide\}/);
  assert.match(slider, /const reorder = \(sourceId:string, targetId:string\)/);
  assert.match(slider, /onDragStart=\{\(\)\s*=>\s*setDragId\(slide\.id\)\}/);
  assert.match(slider, /onDrop=\{e=>\{e\.preventDefault\(\);if\(dragId\)reorder\(dragId,slide\.id\)/);
  assert.match(slider, /ImagePickerField label="Desktop banner"/);
  assert.match(slider, /ImagePickerField label="Mobile banner"/);
  assert.match(slider, /setDevice\('mobile'\)|setDevice\('desktop'\)/);
  assert.match(slider, /setLanguage\('bn'\)/);
  assert.match(slider, /setLanguage\('en'\)/);
  assert.match(slider, /tab==='schedule'/);
  assert.match(slider, /startDate\|\|''/);
  assert.match(slider, /endDate\|\|''/);
  assert.match(slider, /confirmAction\('Delete this slide\?/);
  assert.match(slider, /Preview slide/);
  assert.match(slider, /showArrows/);
  assert.match(slider, /showDots/);
});

test('Website CMS UI exposes draft/published workflow, preview, responsive navigation and dedicated editors', () => {
  const cms = read('src/components/AdminWebsiteCmsTab.tsx');
  assert.match(cms, /type CmsSubTab = .*'homepage'.*'carousel'.*'faculty'.*'testimonials'.*'seo_security'/);
  assert.match(cms, /const selectCmsTab = \(next: CmsSubTab\) => \{ setCmsTab\(next\); setMobileSidebarOpen\(false\); \}/);
  assert.match(cms, /const hasUnsavedChanges = dirtyKeys\.length > 0/);
  assert.match(cms, /Preview Site/);
  assert.match(cms, /Unsaved changes/);
  assert.match(cms, />Discard</);
  assert.match(cms, /Publish Live/);
  assert.match(cms, /setPublishedSnapshot\(JSON\.stringify\(draft\)\)/);
  assert.match(cms, /<AdminCarouselStudio/);
  assert.match(cms, /<AdminNavigationMenuBuilder/);
  assert.match(cms, /<AdminSeoSecuritySettings/);
  assert.match(cms, /<AdminFooterSettingsPanel/);
  assert.match(cms, /<LegalPagesManager/);
  assert.match(cms, /setPreviewOpen\(true\)/);
});


test('Website CMS renders only the manager selected in the settings sidebar', () => {
  const cms = read('src/components/AdminWebsiteCmsTab.tsx');
  assert.match(cms, /\{\(cmsTab === 'header_announcement' \|\| cmsTab === 'header_cta'\) && \(/);
  assert.match(cms, /\{cmsTab === 'header_settings' && \(/);
  assert.match(cms, /\{cmsTab === 'seo_security' && \(/);
  assert.equal((cms.match(/<AdminHeaderPromotionSettings/g) || []).length, 1, 'header promotion editor should have one selected-menu render site');
  assert.equal((cms.match(/<AdminNavigationMenuBuilder/g) || []).length, 1, 'navigation builder should have one selected-menu render site');
  assert.equal((cms.match(/<AdminSeoSecuritySettings/g) || []).length, 1, 'SEO editor should have one selected-menu render site');
  assert.match(cms, /\{\(\['footer_content', 'developer_info', 'footer_contact', 'footer_social'\] as AdminFooterSettingsMode\[\]\)\.includes\(cmsTab as AdminFooterSettingsMode\) && \(/);
});
