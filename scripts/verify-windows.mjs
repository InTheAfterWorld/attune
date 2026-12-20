// Inspect the actual archive. Nothing in win-unpacked is used for acceptance.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { listPackage, extractFile } from '@electron/asar'
import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import pkg from '../package.json' with { type: 'json' }

const smoke = process.argv.includes('--smoke')
const zip = `Attune-${pkg.version}-windows-x64.zip`
const source = `ffmpeg-source-electron-${pkg.devDependencies.electron}.tar.gz`
const dist = resolve('release')
const sha = (name) => hash('sha256', readFileSync(join(dist, name)))
const checksum = sha(zip)
const root = mkdtempSync(join(tmpdir(), 'Attune 测试 '))
const read = (path) => readFileSync(join(root, path))
const files = (path) =>
  readdirSync(path, { recursive: true })
    .filter((name) => statSync(join(path, name)).isFile())
    .map((name) => name.replaceAll('\\', '/'))

function verifyFiles() {
  const runtime = [
    'Attune.exe',
    'LICENSE.electron.txt',
    'LICENSES.chromium.html',
    'chrome_100_percent.pak',
    'chrome_200_percent.pak',
    'd3dcompiler_47.dll',
    'dxcompiler.dll',
    'electron_wer.dll',
    'ffmpeg.dll',
    'icudtl.dat',
    'resources.pak',
    'snapshot_blob.bin',
    'v8_context_snapshot.bin',
    'vk_swiftshader.dll',
    'vk_swiftshader_icd.json',
    'vulkan-1.dll',
    'resources/app.asar'
  ]
  const copies = [
    'resources/foreground.ps1',
    'resources/icon.png',
    'PRIVACY.md',
    'THIRD-PARTY-NOTICES.txt',
    ...files('licenses').map((file) => 'licenses/' + file)
  ]
  const contents = files(root)
  const locales = contents.filter((path) => /^locales\/[\w-]+\.pak$/.test(path))
  for (const lang of ['en-US', 'zh-CN']) assert(locales.includes('locales/' + lang + '.pak'))
  assert.deepEqual(contents.sort(), [...runtime, ...copies, ...locales].sort())
  for (const name of contents) assert(statSync(join(root, name)).size, name)
  for (const file of copies) assert(read(file).equals(readFileSync(file)), file)
  assert.match(read('LICENSE.electron.txt').toString(), /Permission is hereby granted/)
  assert.match(read('LICENSES.chromium.html').toString(), /FFmpeg/i)
  if (process.platform === 'win32') {
    for (const [dest, original] of [
      ['LICENSE.electron.txt', 'LICENSE'],
      ['LICENSES.chromium.html', 'LICENSES.chromium.html']
    ])
      assert(read(dest).equals(readFileSync('node_modules/electron/dist/' + original)), dest)
  }

  const exe = NtExecutable.from(read('Attune.exe'))
  assert.equal(exe.newHeader.fileHeader.machine, 0x8664)
  assert.equal(exe.newHeader.optionalHeaderDataDirectory.get(4).size, 0, 'Expected unsigned beta')
  const { entries } = NtExecutableResource.from(exe)
  const info = Resource.VersionInfo.fromEntries(entries)[0]
  const version = info.getStringValues(info.getAllLanguagesForStringValues()[0])
  assert.equal(version.ProductName, pkg.productName)
  assert(version.FileVersion.startsWith(pkg.version))
  const ico = readFileSync('resources/icon.ico')
  const icons = entries.filter((entry) => entry.type === 3)
  assert(icons.length && icons.every((entry) => ico.includes(Buffer.from(entry.bin))))
  console.log(version.ProductName, version.FileVersion, 'x64, unsigned, icons:', icons.length)

  const asar = join(root, 'resources/app.asar')
  const paths = listPackage(asar).map((file) => file.replaceAll('\\', '/').slice(1))
  const bundled = (name) => extractFile(asar, join(name))
  const manifest = JSON.parse(bundled('package.json'))
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.productName, pkg.productName)
  const assets = files('out').map((f) => 'out/' + f)
  for (const path of assets) {
    assert.match(
      path,
      /^out\/(?:(main|preload)\/index\.js|renderer\/(index\.html|assets\/[\w-]+\.(js|css|woff2)))$/
    )
    assert(bundled(path).equals(readFileSync(path)), path)
    if (path.endsWith('.js'))
      assert.doesNotMatch(
        bundled(path).toString(),
        /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk-proj-)[a-zA-Z0-9_-]{20,}/
      )
  }
  for (const font of ['geist-latin-', 'geist-mono-latin-'])
    assert(
      assets.some((name) => name.includes(font) && name.endsWith('.woff2')),
      font
    )
  const allowed = [
    'package.json',
    'node_modules/zod/LICENSE',
    'node_modules/zod/package.json',
    'node_modules/drizzle-orm/package.json',
    ...assets
  ]
  const expected = new Set(allowed)
  for (const file of allowed) {
    const parts = file.split('/')
    while (parts.pop() && parts.length) expected.add(parts.join('/'))
  }
  assert.deepEqual(paths.sort(), [...expected].sort())
  console.log(
    'Verified',
    contents.length,
    'files,',
    locales.length,
    'locales and',
    paths.length,
    'ASAR entries'
  )
}

try {
  const archive = join(dist, zip)
  if (process.platform === 'win32') {
    execFileSync(
      'pwsh',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:ARCHIVE -DestinationPath $env:DESTINATION; if ((Get-AuthenticodeSignature (Join-Path $env:DESTINATION 'Attune.exe')).Status -ne 'NotSigned') { throw 'Unexpected signature state' }"
      ],
      { env: { ...process.env, ARCHIVE: archive, DESTINATION: root }, stdio: 'inherit' }
    )
  } else execFileSync('unzip', ['-q', archive, '-d', root])
  verifyFiles()
  if (smoke) {
    assert.equal(process.platform, 'win32')
    assert.equal(process.env.ATTUNE_REAL_MINUTE, '1')
    execFileSync(process.execPath, ['tests/packaged.mjs', join(root, 'Attune.exe')], {
      stdio: 'inherit',
      timeout: 150000
    })
  }
  const sums = [checksum + '  ' + zip]
  if (smoke || existsSync(join(dist, source))) sums.push(sha(source) + '  ' + source)
  const path = join(dist, 'SHA256SUMS.txt')
  writeFileSync(path, sums.join('\n') + '\n')
  for (const line of readFileSync(path, 'utf8').trim().split('\n')) {
    const [digest, name] = line.split('  ')
    assert.equal(sha(name), digest)
    console.log(line)
  }
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
