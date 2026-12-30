import type { EngineInterface } from 'claude-code'

import { tx } from './lang'
import { LOGO } from './logo'
import { MOODS } from './moods'
import { INKS } from './paint'

/**
 * 把用量卡片存成一张方图，好拿去发。图上只有那句玩笑和几个数，没有事项名、速记里的话、文件夹。
 * 先写成 SVG，再用 macOS 自带的 sips 转成 PNG，全在这台电脑上做。
 */

/** 图上写什么。isWeek 是一周的还是一天的；when 是哪天或者哪一周；hasAddress 是角上写不写网址。 */
export type Picture = { isWeek: boolean; level: number; title: string; line: string; said: string; name: string; when: string; isDark: boolean; hasAddress: boolean }

const SIDE = 1200
const EDGE = 100
const WIDE = SIDE - 2 * EDGE
const SITE = 'welltold.mimimigu.com'

/** 一个字有多宽，按字号的几分之一算，照 Helvetica 粗体量的，细体只会更窄。SVG 里的字不会自己换行，要先算好在哪断。 */
const WIDTHS: readonly (readonly [string, number])[] = [["ijl'’I|", 0.29], [' .,:;!()[]·-/\\f', 0.34], ['rt*', 0.4], ['“”"', 0.5], ['mMW%—…', 0.95], ['wACDGHKNOQRUVXYZ&@BPES', 0.76]]
const isWide = (c: string) => /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(c)
export const widthOf = (text: string) => [...text].reduce((n, c) => n + (isWide(c) ? 1 : (WIDTHS.find(([all]) => all.includes(c))?.[1] ?? 0.61)), 0)

/** 能不能在 a 和 b 之间断行，断在这儿有多难看：0 是正好，null 是不能断。 */
const breakAt = (before: string, after: string): number | null => {
  const [a, b] = [before.at(-1) ?? '', after[0] ?? '']
  if (/[，。、！？；：”’）》…%.,!?;:)]/.test(b) || b === ' ' || /[“‘（《(]/.test(a)) return null
  // “24 个”“1.4 亿”不拆开
  if (/\d $/.test(before) && isWide(b)) return null
  if (/[，。！？；：]/.test(a)) return 0
  if (a === ' ') return isWide(b) || isWide(before.at(-2) ?? '') ? 0.02 : 0
  return isWide(a) || isWide(b) ? 0.05 : null
}
/** 折成最少的几行，每行差不多长，能断在标点后面就断在那儿。most 是一行最多多宽，和 widthOf 一个单位。 */
export const wrap = (text: string, most: number): string[] => {
  const chars = [...text]
  type Way = { lines: string[]; cost: number }
  /** ways[i]：前 i 个字怎么折最好。 */
  const ways: (Way | undefined)[] = [{ lines: [], cost: 0 }]
  for (let end = 1; end <= chars.length; end++) {
    const ugly = end === chars.length ? 0 : breakAt(chars.slice(0, end).join(''), chars.slice(end).join(''))
    if (ugly === null) continue
    for (let from = 0; from < end; from++) {
      const had = ways[from]
      if (had === undefined) continue
      const line = chars.slice(from, end).join('').trim()
      const wide = widthOf(line)
      if (wide > most) continue
      const way = { lines: [...had.lines, line], cost: had.cost + ugly + (1 - wide / most) ** 2 }
      const best = ways[end]
      if (best === undefined || way.lines.length < best.lines.length || (way.lines.length === best.lines.length && way.cost < best.cost)) ways[end] = way
    }
  }
  return ways[chars.length]?.lines ?? [text]
}
/** 从大到小挑一个字号，折出来不超过两行；都不行就用 last 那么大，几行算几行。thin 是这种粗细比粗体窄多少。 */
const fit = (text: string, sizes: readonly number[], last: number, thin = 1) =>
  [...sizes, last].map(size => ({ size, lines: wrap(text, WIDE / size / thin) })).find((x, i) => x.lines.length <= 2 || i === sizes.length) as { size: number; lines: string[] }

const plain = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** 一张小图里面的东西，去掉最外面那层 svg，好放进大图里。 */
const inside = (svg: string) => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '')

export const drawPicture = (p: Picture): string => {
  const ink = INKS[p.isDark ? 'dark' : 'light']
  // Helvetica 每台 Mac 都有，粗细只有两种，不会挑错；中文由系统接着用苹方
  const text = (said: string, x: number, y: number, size: number, color: string, more = '') => `<text x="${x}" y="${Math.round(y)}" font-family="Helvetica" font-size="${size}" fill="${color}"${more}>${plain(said)}</text>`
  const title = fit(p.title, [88, 80, 72, 64], 56)
  const line = fit(p.line, [48, 44, 42], 44, 0.95)
  const [titleHigh, lineHigh] = [title.size * 1.22, line.size * 1.42]
  // 字从下往上摆，剩下的高度都给图
  const foot = SIDE - EDGE
  const saidAt = foot - 96
  const lineAt = saidAt - 84 - (line.lines.length - 1) * lineHigh
  const titleAt = lineAt - line.size - 52 - (title.lines.length - 1) * titleHigh
  const room = titleAt - title.size - 44 - 76
  const size = Math.min(540, room)
  const top = 76 + (room - size) / 2
  const dots = [0, 1, 2, 3, 4].map(i => `<circle cx="${EDGE + 11 + i * 30}" cy="${foot - 11}" r="${i <= p.level ? 10 : 9}" ${i <= p.level ? `fill="${ink.names.claude}"` : `fill="none" stroke="${ink.dim}" stroke-width="2"`}/>`).join('')
  const mark = p.hasAddress ? SITE : 'welltold'
  const right = SIDE - EDGE
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">`,
    `<rect width="${SIDE}" height="${SIDE}" fill="${ink.ground}"/>`,
    `<g transform="translate(${EDGE - 4} ${Math.round(top)}) scale(${(size / 512).toFixed(4)})">${inside(MOODS[p.level] ?? LOGO)}</g>`,
    ...title.lines.map((l, i) => text(l, EDGE, titleAt + i * titleHigh, title.size, ink.text, ' font-weight="700"')),
    ...line.lines.map((l, i) => text(l, EDGE, lineAt + i * lineHigh, line.size, ink.text)),
    text(p.said, EDGE, saidAt, 40, ink.text),
    dots,
    text(p.name, EDGE + 166, foot, 32, ink.dim),
    // 没见过 welltold 的人，靠这一行知道图上说的是什么，关掉网址也留着
    text(p.isWeek ? tx('我的 Claude Code 这一周', 'My Claude Code week') : tx('我的 Claude Code 这一天', 'My Claude Code day'), right, 126, 36, ink.text, ' text-anchor="end"'),
    text(p.when, right, 174, 30, ink.dim, ' text-anchor="end"'),
    text(mark, right, foot, 28, ink.dim, ' text-anchor="end"'),
    // 标志按网址的宽度往左挪，挨着它
    `<g transform="translate(${Math.round(right - (p.hasAddress ? 286 : 100) - 46)} ${foot - 27}) scale(0.0664)">${inside(LOGO)}</g>`,
    '</svg>',
  ].join('\n')
}

/** 存进“下载”文件夹，再在访达里指给人看。同名的那个要是别的图，就换个名字，不盖掉。没存成就说为什么。 */
export async function savePicture($: EngineInterface, name: string, picture: Omit<Picture, 'isDark'>, look: 'auto' | 'light' | 'dark'): Promise<string> {
  // 跟着 Claude 走的时候，插件问不到 Claude 是亮是暗，照系统的来
  const isDark = look === 'auto' ? (await $.process.run(['/usr/bin/defaults', 'read', '-g', 'AppleInterfaceStyle']).then(r => r.stdout, () => '')).includes('Dark') : look === 'dark'
  const temp = `${((await $.env.get('TMPDIR')) ?? '/tmp').replace(/\/+$/, '')}/${name}-${await $.clock.now()}`
  const [svg, png] = [`${temp}.svg`, `${temp}.png`]
  try {
    await $.fs.write(svg, drawPicture({ ...picture, isDark }))
    // 转不出来时 sips 有时也说成功，所以看的是图在不在
    await $.process.run(['/usr/bin/sips', '-s', 'format', 'png', svg, '--out', png], { timeoutMs: 20_000 }).catch(() => {})
    if (!(await $.fs.exists(png).catch(() => false))) return tx('图片没做出来。它要用 macOS 自带的一个工具，这里没找到或者没跑成。', "Couldn't make the image. It needs a tool that comes with macOS, and that tool is missing or failed.")
    const path = await keep($, png, `${await $.env.get('HOME')}/Downloads/${name}`)
    if (path === '') return tx('没能存进“下载”文件夹。可能是磁盘满了，也可能是 Claude 没有这个文件夹的权限（在“系统设置 > 隐私与安全性”里看）。', "Couldn't save to Downloads. The disk may be full, or Claude may not have access to that folder (System Settings > Privacy & Security).")
    await $.process.run(['/usr/bin/open', '-R', path]).catch(() => {})
    return ''
  } catch {
    return tx('图片没存成，临时文件写不进去。', "Couldn't save the image: the temporary file couldn't be written.")
  } finally {
    for (const f of [svg, png]) await $.fs.remove(f).catch(() => {})
  }
}

/** 把做好的图放到 to.png；那儿已经有一张一模一样的就用它，是别的就往后排 -2、-3。放不进去是空的。 */
async function keep($: EngineInterface, png: string, to: string): Promise<string> {
  try {
    const mine = (await $.fs.read(png, { as: 'bytes' })).base64
    for (let n = 1; n < 100; n++) {
      const path = `${to}${n === 1 ? '' : `-${n}`}.png`
      if (!(await $.fs.exists(path))) {
        try {
          await $.fs.copy(png, path)
          return path
        } catch {
          // 磁盘满了会剩下半张，拿掉；这个名字刚才还空着，删不到别人的
          await $.fs.remove(path).catch(() => {})
          return ''
        }
      }
      if ((await $.fs.read(path, { as: 'bytes' }).catch(() => null))?.base64 === mine) return path
    }
  } catch {
    // 多半是没有权限看这个文件夹
  }
  return ''
}
