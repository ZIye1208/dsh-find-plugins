import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))

/**
 * 版本门是**外部判定**：宿主 @deepseek-ai/dsh-app-boot 的 evaluatePluginCompatibility
 * 拿运行时版本对 engines.dsh 做 semver.satisfies(..., { includePrerelease: true })，
 * 有 engines.dsh 时只看它（peer 范围不参与），不满足就整包跳过——
 * 日志只有一行 "skipping profile bundle"，插件连 apply 的机会都没有。
 *
 * 坑在预发布标识符的优先级：0.3.0-rc.1 > 0.3.0-0，因为"纯数字标识符优先级最低"。
 * 于是上界写成 <0.3.0-0 会把 0.3.0 的**所有预发布**挡在门外，0.3.0-rc.1 就是这么
 * 被拦掉的；上界要写 <下一个minor的-0>（如 <0.5.0-0）才等于"该 minor 之前的全部"。
 *
 * 这条守卫锁的是"下次别再手滑写下界"。
 */
test('engines.dsh 放行 0.4.x 预发布，只挡 0.5.0 及以后', () => {
  assert.match(manifest.engines?.dsh ?? '', /<0\.5\.0-0/)
  assert.doesNotMatch(manifest.engines.dsh, /<0\.3\.0-0/)
  assert.doesNotMatch(manifest.engines.dsh, /<0\.4\.0-0/)
})

/**
 * engines.dsh 缺失时门会回落到所有 @deepseek-ai/dsh-* 的 peer 范围逐个比对，
 * 所以 peer 与 engines.dsh 必须是同一套口径，否则谁在都说得通、谁不在都拦。
 */
test('dsh-tools peer 覆盖 0.4.x，且 dev 与 peer 同步', () => {
  const peer = manifest.peerDependencies?.['@deepseek-ai/dsh-tools'] ?? ''
  assert.match(peer, /\^0\.3\.0-0/)
  assert.match(peer, /\^0\.4\.0-0/)
  // devDependencies 落后的话本地装的是旧 dsh-tools，测到的不是宿主那份实例
  assert.equal(manifest.devDependencies?.['@deepseek-ai/dsh-tools'], peer)
})

test('README 声明的适配上界与 manifest 一致', () => {
  for (const file of ['README.md', 'README.en.md']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8')
    assert.match(text, /0\.5\.0/, `${file} 没写 0.5.0 上界`)
    assert.doesNotMatch(text, /0\.3\.0 之前|0\.4\.0 之前|\bexcluding\) 0\.[34]\.0/, `${file} 还留着旧上界`)
  }
})
