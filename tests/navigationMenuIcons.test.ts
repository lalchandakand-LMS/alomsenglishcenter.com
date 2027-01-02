import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

test('top-level header links render without icons while dropdown links support Admin-uploaded icons', () => {
  const navbar = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
  const builder = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminNavigationMenuBuilder.tsx'), 'utf8');
  const types = fs.readFileSync(path.resolve(process.cwd(), 'src/types/lms.ts'), 'utf8');
  assert.ok(navbar.includes('const content = <span>{item.label}</span>;'), 'primary menu items must not render an icon');
  assert.match(navbar, /lp\.iconUrl \? <img/);
  assert.match(navbar, /iconUrl: item\.iconUrl/);
  assert.match(builder, /Upload Custom Submenu Icon/);
  assert.match(builder, /selected\.group === 'primary'/);
  assert.match(types, /iconUrl\?: string/);
});
