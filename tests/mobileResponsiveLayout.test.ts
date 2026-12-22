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
