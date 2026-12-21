import {createRequire, builtinModules} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
// @forge:code
// id: parse_typescript_source_facts
// name: Parse TypeScript source facts
// description: Use the configured project's native TypeScript AST for imports and symbol anchors
//   without executing application source.
// component: component:model_engine
// verification:
//   required: []
// @forge:end
// Parse project TypeScript with its native compiler, never by importing application code.
const [root, file] = process.argv.slice(2);
try {
  const require = createRequire(resolve(root, 'package.json'));
  const ts = require('typescript');
  const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const imports = [], symbols = [], unsupported = [];
  function visit(node, parents=[]) {
    let next = parents;
    if (node.name && ts.isIdentifier(node.name) &&
        (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) ||
         ts.isVariableDeclaration(node) || ts.isMethodDeclaration(node))) {
      symbols.push([...parents, node.name.text].join('.'));
      if (ts.isClassDeclaration(node)) next = [...parents, node.name.text];
    }
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
      imports.push(node.moduleSpecifier.text);
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)
        && ts.isStringLiteralLike(node.moduleReference.expression))
      imports.push(node.moduleReference.expression.text);
    if (ts.isCallExpression(node)) {
      const target = node.expression.getText(tree);
      if (target === 'require' || node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        if (node.arguments.length && ts.isStringLiteralLike(node.arguments[0])) imports.push(node.arguments[0].text);
        else unsupported.push('Nonliteral module load');
      }
      if (/^(test|it|describe)(\.(skip|only|todo))?$/.test(target) &&
          node.arguments.length && ts.isStringLiteralLike(node.arguments[0])) symbols.push(node.arguments[0].text);
    }
    ts.forEachChild(node, child => visit(child, next));
  }
  visit(tree);
  if (tree.parseDiagnostics.length) unsupported.push('TypeScript parse diagnostics');
  const normalized = [...new Set(imports.flatMap(value =>
    builtinModules.includes(value) && !value.startsWith('node:') ? [value, 'node:' + value] : [value]))];
  process.stdout.write(JSON.stringify({imports:normalized, symbols, unsupported}));
} catch {
  process.stdout.write(JSON.stringify({imports:[], symbols:[], unsupported:['Project TypeScript compiler unavailable']}));
  process.exitCode = 1;
}
