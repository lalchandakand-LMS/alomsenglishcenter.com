import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const app = read('apps/mobile/App.tsx');
const liveKit = read('apps/mobile/src/LiveKitNativeClassroomScreen.tsx');
const staff = read('apps/mobile/src/StaffDashboardScreen.tsx');

test('mobile hero carousel cards adapt to narrow viewport widths', () => {
  assert.match(app, /useWindowDimensions/);
  assert.match(app, /width:\s*Math\.max\(220,\s*Math\.min\(286,\s*viewportWidth\s*-\s*44\)\)/);
  assert.match(app, /heroCarousel:\s*\{[^}]*marginHorizontal:\s*-2/s);
});

test('mobile app, LiveKit classroom and staff workspace retain scrollable layouts', () => {
  assert.match(app, /SafeAreaView/);
  assert.match(app, /KeyboardAvoidingView/);
  assert.match(app, /ScrollView/);
  assert.match(liveKit, /FlatList/);
  assert.match(liveKit, /ScrollView/);
  assert.match(staff, /ScrollView/);
});


test('Admin Media Library stacks its folders and asset inspector on mobile and scales the image grid', () => {
  const media = read('src/components/AdminMediaLibraryTab.tsx');
  assert.match(media, /grid gap-4 xl:grid-cols-\[190px_minmax\(0,1fr\)\]/);
  assert.match(media, /grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6/);
  assert.match(media, /min-w-0 space-y-3/);
  assert.match(media, /max-w-md flex-col overflow-y-auto/);
  assert.match(media, /flex flex-wrap items-center gap-2/);
});

test('Admin Carousel Studio uses a stacked mobile workspace and a distinct phone-shaped preview', () => {
  const slider = read('src/components/AdminCarouselStudio.tsx');
  assert.match(slider, /grid grid-cols-1 xl:grid-cols-\[minmax\(0,1\.15fr\)_minmax\(300px,0\.85fr\)\]/);
  assert.match(slider, /device==='mobile'\?'max-w-\[360px\] aspect-\[4\/5\]':'w-full aspect-\[16\/7\]'/);
  assert.match(slider, /max-w-full font-black leading-tight break-words/);
  assert.match(slider, /flex flex-wrap items-center justify-between gap-2/);
  assert.match(slider, /onClick=\{\(\)=>setDevice\('mobile'\)\}/);
});

test('Admin Website CMS has a dismissible mobile settings drawer and min-width-safe content column', () => {
  const cms = read('src/components/AdminWebsiteCmsTab.tsx');
  assert.match(cms, /grid grid-cols-1 xl:grid-cols-\[245px_minmax\(0,1fr\)\]/);
  assert.match(cms, /mobileSidebarOpen \? "fixed inset-y-0 left-0 z-50 w-\[min\(88vw,320px\)\] overflow-y-auto shadow-2xl" : "hidden xl:block"/);
  assert.match(cms, /aria-label="Open settings menu"/);
  assert.match(cms, /aria-label="Close settings menu"/);
  assert.match(cms, /min-w-0 space-y-5/);
  assert.match(cms, /const selectCmsTab = \(next: CmsSubTab\) => \{ setCmsTab\(next\); setMobileSidebarOpen\(false\); \}/);
});
