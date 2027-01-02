import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

test('App does not return from a conditional before its last hook', () => {
  const source = ts.createSourceFile('App.tsx', fs.readFileSync('src/App.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const app = source.statements.find((statement): statement is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(statement) && statement.name?.text === 'App'
  );
  assert.ok(app?.body);
  const statements = app.body.statements;
  const containsHook = (node: ts.Node): boolean => {
    if (ts.isFunctionLike(node)) return false;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^use[A-Z]/.test(node.expression.text)) return true;
    return ts.forEachChild(node, containsHook) ?? false;
  };
  const containsReturn = (node: ts.Node): boolean => {
    if (ts.isFunctionLike(node)) return false;
    if (ts.isReturnStatement(node)) return true;
    return ts.forEachChild(node, containsReturn) ?? false;
  };
  const lastHook = statements.findLastIndex(containsHook);
  assert.ok(lastHook >= 0);
  for (const statement of statements.slice(0, lastHook)) {
    assert.equal(containsReturn(statement), false, 'Move conditional rendering below all App hooks');
  }
});
