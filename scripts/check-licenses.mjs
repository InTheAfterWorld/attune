// Build the same output we package. Only --write regenerates the checked-in files.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { basename } from 'node:path'
import { build } from 'electron-vite'

const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const json = (path) => JSON.parse(read(path))
const lock = json('package-lock.json').packages
const packages = new Map()

function include(path, role) {
  if (!packages.has(path)) packages.set(path, new Set())
  packages.get(path).add(role)
}

function packagePath(id) {
  return id
    .replaceAll('\\', '/')
    .match(/(?:^|\/)((?:node_modules\/(?:@[^/]+\/)?[^/]+\/?)+)/)?.[1]
    .replace(/\/$/, '')
}

const inventory = {
  name: 'attune:licenses',
  enforce: 'post',
  generateBundle(options, bundle) {
    const target = basename(options.dir)
    for (const file of Object.values(bundle)) {
      if (file.type === 'chunk') {
        for (const id of Object.keys(file.modules)) {
          const path = packagePath(id)
          if (path) include(path, target)
          else if (id.startsWith('\0')) {
            const helper = id.match(/^\0(vite|rolldown)\//)
            assert(helper, `Review generated module ${id}`)
            include(`node_modules/${helper[1]}`, 'runtime helper')
          }
        }
        for (const id of [...file.imports, ...file.dynamicImports]) {
          assert(bundle[id] || isBuiltin(id) || id === 'electron', `Review external import ${id}`)
        }
      } else if (file.fileName.endsWith('.css')) {
        if (file.source.includes('/*! tailwindcss v')) include('node_modules/tailwindcss', 'CSS')
      } else if (!file.fileName.endsWith('.html')) {
        for (const source of file.originalFileNames) {
          const path = packagePath(source)
          assert(path && source.endsWith('.woff2'), `Review asset ${source}`)
          include(path, 'font')
        }
        assert(file.originalFileNames.length, `Review asset ${file.fileName}`)
      }
    }
    // These imports re-export the modules above and have no separate chunk.
    for (const id of this.getModuleIds()) {
      const path = packagePath(id)
      if (path === 'node_modules/motion' || path === 'node_modules/radix-ui') include(path, 'entry package')
    }
  }
}
await build({ plugins: [inventory] })

// These upstream texts are absent from the npm tarballs. Review them on upgrades.
const pinned = {
  'drizzle-orm': '1.0.0-rc.6',
  'motion-utils': '15.0.0',
  '@fontsource-variable/geist': '5.3.1',
  '@fontsource-variable/geist-mono': '5.3.1',
  electron: '45.8.2'
}
for (const [name, version] of Object.entries(pinned)) {
  assert.equal(lock[`node_modules/${name}`].version, version, `Review upstream notices for ${name}`)
}
for (const [file, sha] of Object.entries({
  'drizzle-orm.txt': 'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4',
  'bezier-easing.txt': '32bfd1097d45b41ca6792bf07b389b26ee4045e7f7db28349f4199eef889c516',
  'FFmpeg-LGPL-2.1.txt': '246041b6ecf9bc32d718a62c57877c78b5eb397b6467e74ed7ae2626ab189c30'
})) {
  assert.equal(
    createHash('sha256')
      .update(read(`licenses/${file}`))
      .digest('hex'),
    sha,
    file
  )
}

const credits = read('licenses/redistribution.txt')
assert(
  credits.includes(`ffmpeg-source-electron-${pinned.electron}.tar.gz`),
  'Check the FFmpeg source reference'
)
const groups = new Map()
const index = []
for (const path of [...packages.keys()].sort()) {
  const { name, version, license, repository } = json(`${path}/package.json`)
  assert.equal(lock[path]?.version, version, `Run npm ci to restore ${path}`)
  assert.equal(lock[path].license, license, `Review license metadata for ${name}`)
  const origin = (repository.url ?? repository)
    .replace(/^git\+/, '')
    .replace(/^git@github.com:/, 'https://github.com/')
    .replace(/(\.git|\/)$/, '')
  const id = `${name} ${version}`
  let location = 'licenses/drizzle-orm.txt'
  if (name !== 'drizzle-orm') {
    const files = readdirSync(path)
      .filter((file) => /licen[sc]e|copyright|notice|copying/i.test(file))
      .sort()
    assert(files.length, `No license found for ${id}`)
    let text = files.map((file) => read(`${path}/${file}`).trimEnd()).join('\n\n')
    // Only Vite's own preload helper ships. Its build dependencies stay on the build host.
    if (name === 'vite') text = text.split('# Licenses of bundled dependencies')[0].trimEnd()
    assert(text.length > 500, `Check license text for ${id}`)
    if (!groups.has(text)) groups.set(text, { number: groups.size + 1, names: [] })
    groups.get(text).names.push(id)
    location = `licenses/npm.txt [${groups.get(text).number}]`
  }
  const label = name === 'lucide-react' ? 'ISC and MIT (Feather)' : license
  index.push(`${id}  (${[...packages.get(path)].sort().join(', ')})\n  ${label}  |  ${location}\n  ${origin}`)
}

const header = `Attune third-party notices
==========================

See licenses/redistribution.txt for asset credits, embedded code, source locations
and redistribution terms. These notices apply to the components identified here.

Electron ${pinned.electron}  |  LICENSE.electron.txt
Chromium 156.0.8078.159, Node.js 24.24.0 and SQLite 3.54.1  |  LICENSES.chromium.html
FFmpeg  |  LICENSES.chromium.html and licenses/FFmpeg-LGPL-2.1.txt
BezierEasing in Motion  |  licenses/bezier-easing.txt

Packages in the production build
--------------------------------`
const texts = [...groups].map(([text, { number, names }]) => `[${number}] ${names.join('\n    ')}\n\n${text}`)
const outputs = {
  'THIRD-PARTY-NOTICES.txt': [header, ...index].join('\n\n') + '\n',
  'licenses/npm.txt': texts.join('\n\n\n') + '\n'
}
for (const [path, content] of Object.entries(outputs)) {
  if (process.argv.includes('--write')) writeFileSync(path, content)
  else if (read(path) !== content)
    throw new Error(`Review ${path}, then run node scripts/check-licenses.mjs --write`)
}
console.log(`Checked ${packages.size} packages in the production build.`)
