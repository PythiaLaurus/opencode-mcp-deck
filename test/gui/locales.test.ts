import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

import { desktopLocales } from '../../scripts/desktop-locales'

const catalogs = desktopLocales().map((locale) => ({
  locale,
  messages: JSON.parse(readFileSync(`gui/locales/${locale}.json`, 'utf8')) as Record<string, string>,
}))
const english = catalogs.find(({ locale }) => locale === 'en')!.messages

function placeholders(text: string) {
  return [...text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/gu)].map((match) => match[1]).sort()
}

test('every Desktop catalog has complete, nonempty messages and the fallback placeholders', () => {
  expect(desktopLocales()).toEqual(expect.arrayContaining(['en', 'zh']))
  const keys = Object.keys(english).sort()
  const shared = new Set(['MCP', 'MCP Deck', 'MCP Deck {{version}}', 'MCP · {{name}}', 'Code Mode'])

  for (const { locale, messages } of catalogs) {
    expect(Object.keys(messages).sort(), locale).toEqual(keys)
    for (const key of keys) {
      const value = messages[key]
      const where = `${locale}: ${key}`

      expect(value.trim(), where).not.toBe('')
      expect(placeholders(value), where).toEqual(placeholders(key))

      if (locale === 'zh' && !shared.has(key)) expect(value, where).toMatch(/\p{Script=Han}/u)

      if (locale === 'en') expect(value, where).not.toMatch(/\p{Script=Han}/u)
    }
  }
})

// Follow both branches even when the fixture never opens the corresponding UI.
function literals(expression: ts.Expression): string[] {
  let node = expression

  while (ts.isParenthesizedExpression(node)) node = node.expression

  if (ts.isStringLiteralLike(node)) return node.text ? [node.text] : []

  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)]

  if (ts.isBinaryExpression(node) && ['||', '??'].includes(node.operatorToken.getText()))
    return [...literals(node.left), ...literals(node.right)]

  return []
}

function audit(file: string, text: string) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const problems: string[] = []
  const gui = file.startsWith('gui/')

  function report(node: ts.Node, issue: string) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart())

    problems.push(`${file}:${line + 1}: ${issue}`)
  }

  function check(node: ts.Expression, args?: ts.Expression) {
    for (const key of literals(node)) {
      if (!Object.hasOwn(english, key)) report(node, `missing key: ${key}`)

      const required = placeholders(key)

      if (required.length === 0) continue

      const supplied = args && ts.isObjectLiteralExpression(args) ? args.properties.map((p) => p.name?.getText()) : []

      for (const name of required) if (!supplied.includes(name)) report(node, `missing ${name} for ${key}`)
    }
  }

  function hasWords(node: ts.Expression) {
    return literals(node).some((value) => /\p{Letter}/u.test(value))
  }

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText()
      const [first, second, third] = node.arguments

      if (/(?:^|\.)(?:t|translate|localize)$/u.test(name) && first) check(first, second)

      if (
        !gui &&
        name === 'requireText' &&
        ts.isStringLiteral(second) &&
        !Object.hasOwn(english, `${second.text} is required`)
      )
        report(node, `missing required field: ${second.text}`)

      if (gui && name === 'section') check(third)

      if (gui && name === 'ui.text' && hasWords(first)) report(node, 'translate visible text')
    }

    if (ts.isPropertyAssignment(node)) {
      const name = node.name.getText()

      if (['message', 'reason', 'error'].includes(name)) check(node.initializer)

      if (
        gui &&
        ['title', 'description', 'label', 'placeholder', 'help', 'text'].includes(name) &&
        hasWords(node.initializer)
      )
        report(node, `translate visible ${name}`)
    }

    if (!gui && ts.isNewExpression(node) && node.expression.getText() === 'Error' && node.arguments?.[0])
      check(node.arguments[0])

    checkTables(node)
    ts.forEachChild(node, visit)
  }

  function checkTables(node: ts.Node) {
    // Tables and state fields are translated at render time.
    if (
      ts.isVariableDeclaration(node) &&
      ['STATUS_LABELS', 'STATUS_HINTS', 'changeLabels'].includes(node.name.getText()) &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      for (const entry of node.initializer.properties) if (ts.isPropertyAssignment(entry)) check(entry.initializer)
    }

    if (
      ts.isForOfStatement(node) &&
      node.initializer.getText() === 'const title' &&
      ts.isArrayLiteralExpression(node.expression)
    ) {
      for (const title of node.expression.elements) check(title)
    }

    if (ts.isFunctionDeclaration(node) && node.name?.text === 'syncError' && node.body) {
      for (const statement of node.body.statements) {
        const result = ts.isIfStatement(statement) ? statement.thenStatement : statement

        if (ts.isReturnStatement(result) && result.expression) check(result.expression)
      }
    }
  }

  visit(source)

  return problems
}

test('Desktop translation calls and static RPC errors have catalog entries', () => {
  const files = [
    ...[...new Bun.Glob('gui/**/*.js').scanSync('.')].map((file) => file.replaceAll('\\', '/')),
    'src/features/native-mcp-config/server.ts',
    'src/features/native-mcp-config/model/config.ts',
    'src/features/sidebar-settings/server/mcp-deck-preferences.ts',
    'src/entities/preferences/model/group-edit.ts',
    'src/entities/preferences/model/preset-name.ts',
  ]

  expect(files).toContain('gui/settings.js')
  expect(files.flatMap((file) => audit(file, readFileSync(file, 'utf8')))).toEqual([])
})

test('identical omissions in all languages, missing arguments and untranslated labels fail the audit', () => {
  const issues = audit(
    'gui/fixture.js',
    `
    t(flag ? 'All folders' : 'Missing in both')
    runtime.t('Folder: {{folder}}', { path })
    ui.button({ label: 'Untranslated' })
  `,
  )

  expect(issues).toEqual([
    'gui/fixture.js:2: missing key: Missing in both',
    'gui/fixture.js:3: missing folder for Folder: {{folder}}',
    'gui/fixture.js:4: translate visible label',
  ])
})
