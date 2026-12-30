import type { Use } from '../types'
import { tx } from './lang'
import { daysApart, shiftDay, shortNumber } from './text'
import { quip } from './quips'
import { LEVELS_EN, SHIFTS_EN, TITLES_EN } from './usage-en'

/** 过完的一天、一周用了多少，写成一张好玩的卡片：一个标题、一句话，加一张小图。数字是估算，图个有意思。 */

const DAY = 86_400_000
const HOUR = 3_600_000

/** 几段起止时刻各在哪天占了多少毫秒：重叠的只算一次，from 之前的不算，跨零点的切开。midnight 是 today 零点的时刻。 */
export const msByDay = (spans: readonly (readonly [number, number])[], from: number, midnight: number, today: string) => {
  const by: Record<string, number> = {}
  let to = from
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    let at = Math.max(a, to)
    while (at < b) {
      const n = Math.floor((at - midnight) / DAY)
      const end = Math.min(b, midnight + (n + 1) * DAY)
      const day = shiftDay(today, n)
      by[day] = (by[day] ?? 0) + end - at
      at = end
    }
    to = Math.max(to, b)
  }
  return by
}

/** 账上每天实际用了多少，按干活的时刻算，不管记在哪条速记头上。一种行是一轮一行，on 写着各天多少毫秒，钱和 token 照时间分；另一种是补算的，一天一行。 */
export const parseUses = (file: string) => {
  const uses: Record<string, Use> = {}
  const add = (day: string, usd: number, ms: number, tokens: number) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return
    const had = uses[day] ?? { usd: 0, ms: 0, tokens: 0 }
    uses[day] = { usd: had.usd + usd, ms: had.ms + ms, tokens: had.tokens + tokens }
  }
  for (const line of file.split('\n')) {
    try {
      const r = JSON.parse(line) as Record<string, unknown>
      const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : 0)
      if (typeof r['day'] === 'string') add(r['day'], n(r['usd']), n(r['ms']), n(r['tokens']))
      if (typeof r['on'] !== 'object' || r['on'] === null) continue
      const days = Object.entries(r['on'])
      const all = days.reduce((sum, [, ms]) => sum + n(ms), 0)
      for (const [day, ms] of days) {
        const part = all > 0 ? n(ms) / all : 1 / days.length
        add(day, n(r['usd']) * part, n(ms), n(r['tokens']) * part)
      }
    } catch {
      // 写坏的行跳过
    }
  }
  return uses
}

/** 几份、几天的用量加在一起；什么都没用就是 null。 */
export const sumUse = (all: readonly (Use | undefined)[]): Use | null => {
  const sum = { usd: 0, ms: 0, tokens: 0 }
  for (const u of all) {
    sum.usd += u?.usd ?? 0
    sum.ms += u?.ms ?? 0
    sum.tokens += u?.tokens ?? 0
  }
  return sum.ms > 0 || sum.tokens > 0 ? sum : null
}

/** 五档的名字，和五张图一一对应。 */
const LEVELS = ['躺平', '热身', '上班', '冲刺', '拼命'] as const
export const levelName = (level: number) => tx<readonly string[]>(LEVELS, LEVELS_EN)[level] ?? ''
/**
 * 一天到多少算进下一档，时间和 token 哪样高算哪样；一周按五个工作日算。
 * token 的线照 Vibe Usage 2026 年 12 月公布的 1583 个重度用户的日用量分位数定：四分之一、一半、四分之三、前 5%。
 * 它公布的是不含缓存读取的（180 万、514 万、1356 万，前 5% 由九成的 3404 万和 99% 的 1.32 亿推算，约 5450 万），缓存读取占 95.4%，除回来就是下面的数。
 * 时间没有公开的分布，照常理定：干半天、干一整天半、一个 agent 从零点干到零点。
 * 不看普通公司的平均数（每人每天 13 美元，九成不到 30 美元）：用得上这个插件的人几乎天天超过，分不出档。
 */
const STEPS = { ms: [1, 4, 12, 24].map(h => h * HOUR), tokens: [4e7, 1.1e8, 3e8, 1.2e9] }
/** 第几档，从 0 到 4。 */
export const levelOf = (use: Use, isWeek: boolean) =>
  Math.max(...(['ms', 'tokens'] as const).map(key => STEPS[key].filter(step => use[key] >= step * (isWeek ? 5 : 1)).length))

/**
 * 换算用的数，都是公开的估算：
 * 电，每亿 token 约 5.3 度，来自 Zeke Hausfather 2026 年按自己的 Claude Code 用量做的估算（32 亿 token 约 170 度，上下限 70 到 330）；
 * 水，每度电约 1.1 升，来自 Google 2025 年公布的单次提问数据（0.24 瓦时、0.26 毫升）；
 * 一个 token 约 0.75 个英文词。
 */
const KWH = 170 / 3.2e9
const LITRE = 0.26 / 0.24
const WORD = 0.75

/** 从能用的里面按 seed 轮着挑：同一天每次打开都一样，挨着的两天不一样。 */
const pick = <T>(list: readonly T[], seed: number): T | undefined => list[((seed % list.length) + list.length) % list.length]

/**
 * 标题只说状态，不说具体干了多久：档位可能是 token 顶上去的，时间未必长。
 * 每天的一档至少八句，而且句数不能是七的倍数：这样一周里不重样，每个周一也不会总是同一句。
 */
const TITLES: Record<'day' | 'week', readonly (readonly string[])[]> = {
  day: [
    [
      '这一天，agent 在划水',
      'agent 露了个脸，就没影了',
      '这一天，agent 开着省电模式',
      'agent 躺平了一天',
      '这一天，agent 的主业是发呆',
      'agent 椅子还没坐热就走了',
      '这一天，agent 主要负责打盹',
      'agent 打了个招呼，又睡着了',
      'agent 差不多放了一天假',
    ],
    [
      'agent 一边喝咖啡，一边干活',
      '这一天，agent 连汗都没出',
      'agent 干一会儿，歇一会儿',
      '这一天，agent 只是热了热身',
      'agent 还没使劲，就下班了',
      '这一天，agent 活不多，心情不错',
      'agent 不紧不慢地干了点活',
      '这一天，agent 挂着一挡慢慢开',
    ],
    [
      'agent 踏踏实实上班',
      '这一天，agent 对得起电费',
      'agent 坐下来，就没怎么站起来',
      '这一天，agent 正常营业',
      'agent 开着巡航，一路平稳',
      '这一天，agent 是模范员工',
      'agent 埋头干活，没怎么抬头',
      '这一天，agent 干得稳稳当当',
    ],
    [
      'agent 一路小跑',
      '这一天，agent 的键盘都冒烟了',
      'agent 连咖啡都没顾上喝',
      '这一天，agent 忙得脚不沾地',
      'agent 忙得忘了自己不用吃饭',
      '这一天，agent 像在赶末班车',
      'agent 跑出了一身汗',
      '这一天，agent 恨不得多长两只手',
    ],
    [
      'agent 使出了全身力气',
      '这一天，机房的风扇都在喊累',
      'agent 一脚油门踩到了底',
      '这一天，agent 拼了',
      'agent 加满了油，一滴没剩',
      '这一天，agent 的字典里没有“休息”',
      'agent 一个顶一支球队',
      '这一天，agent 火力全开',
    ],
  ],
  week: [
    ['这一周，agent 在划水', 'agent 把一周过成了周末', '这一周，agent 开着省电模式', 'agent 躺平了一周', '这一周，agent 的主业是发呆', 'agent 差不多放了一周的假', '这一周，agent 主要负责打盹'],
    ['agent 喝着咖啡过了一周', '这一周，agent 连汗都没出', 'agent 干一阵，歇一阵', '这一周，agent 只是热了热身', 'agent 不紧不慢地干了一周', '这一周，agent 活不多，心情不错', 'agent 挂着一挡，慢慢开了一周'],
    ['agent 踏踏实实上了一周班', '这一周，agent 对得起电费', 'agent 开着巡航，稳稳跑了一周', '这一周，agent 正常营业', 'agent 当了一周模范员工', '这一周，agent 干得稳稳当当', 'agent 埋头干了一周，没怎么抬头'],
    ['agent 小跑了一周', '这一周，agent 的键盘都冒烟了', 'agent 忙得忘了还有周末', '这一周，agent 忙得脚不沾地', 'agent 一周都没顾上喝咖啡', '这一周，agent 像在赶末班车', 'agent 跑出了一身汗'],
    ['agent 使出了全身力气', '这一周，机房的风扇都在喊累', 'agent 一脚油门踩了一周', '这一周，agent 拼了', 'agent 加满了油，一滴没剩', '这一周，agent 的字典里没有“周末”', '这一周，agent 火力全开'],
  ],
}
/** 干满两个班的，说顶几天的班，这个最有话题。n 是几天的班，h 是一共多少小时。 */
const SHIFTS: Record<'day' | 'week', readonly ((n: number, h: number) => string)[]> = {
  day: [
    n => `一天的工夫，agent 上了 ${n} 天的班`,
    n => `真要算考勤，这天得给 agent 记 ${n} 天`,
    (n, h) => (h > 24 ? `agent 的一天，有 ${h} 个小时` : `24 小时里，agent 塞进了 ${n} 个工作日`),
    n => `你过了一天，agent 过了 ${n} 个工作日`,
    n => `agent 要是领日薪，这天得领 ${n} 份`,
    n => `别人上一天班，agent 上了 ${n} 天`,
    n => `日历才翻一页，agent 已经上完 ${n} 天班`,
    n => `这一天，agent 一个顶 ${n} 个`,
    n => `agent 一天干完了 ${n} 天的活`,
  ],
  week: [
    n => `一周的工夫，agent 上了 ${n} 天的班`,
    n => `真要算考勤，这周得给 agent 记 ${n} 天`,
    n => `你过了一周，agent 过了 ${n} 个工作日`,
    n => `agent 要是领日薪，这周得领 ${n} 份`,
    n => `别人上五天班，agent 上了 ${n} 天`,
    n => `日历才翻七页，agent 已经上完 ${n} 天班`,
    n => `agent 一周干完了 ${n} 天的活`,
  ],
}

const hours = (ms: number) => (ms < HOUR ? `${Math.max(1, Math.round(ms / 60_000))} ${tx('分钟', 'min')}` : `${ms < 10 * HOUR ? Number((ms / HOUR).toFixed(1)) : Math.round(ms / HOUR)} ${tx('小时', 'hr')}`)
const tokensOf = (n: number) => (n >= 1e8 ? `${Number((n / 1e8).toFixed(1))} 亿` : n >= 1e4 ? `${Math.round(n / 1e4)} 万` : String(Math.round(n)))

/** 一天的数换成那句话要用的样子。 */
const factsOf = (from: string, use: Use, isWeek: boolean) => ({ words: use.tokens * WORD, kwh: use.tokens * KWH, litre: use.tokens * KWH * LITRE, hours: use.ms / HOUR, tokens: use.tokens, level: levelOf(use, isWeek), isWeek, seed: seedOf(from, isWeek) })
const seedOf = (from: string, isWeek: boolean) => Math.floor(daysApart('2024-01-01', from) / (isWeek ? 7 : 1))

/** from 以前每天、每周各用了多少，从早到晚。 */
const before = (uses: Readonly<Record<string, Use>>, from: string, isWeek: boolean): [string, Use][] => {
  const by = new Map<string, Use[]>()
  for (const day of Object.keys(uses).sort()) {
    const n = daysApart('2024-01-01', day)
    const at = isWeek ? shiftDay(day, -(((n % 7) + 7) % 7)) : day
    if (at < from && day >= '2024-01-01') by.set(at, [...(by.get(at) ?? []), uses[day] as Use])
  }
  return [...by].flatMap(([at, all]) => {
    const use = sumUse(all)
    return use === null ? [] : [[at, use] as [string, Use]]
  })
}

/** 一张卡片上写什么。from 是那一天，或者那一周的周一；uses 是每天的用量，有了它，前些天说过的话就不会很快又说一遍。 */
export const fun = (from: string, use: Use, isWeek: boolean, uses: Readonly<Record<string, Use>> = {}) => {
  const level = levelOf(use, isWeek)
  const seed = seedOf(from, isWeek)
  // 按一天 8 小时算，顶几天的班
  const shifts = use.ms / (8 * HOUR)
  const isMany = shifts >= (isWeek ? 6.75 : 1.75)
  const span = isWeek ? 'week' : 'day'
  const title = isMany && level > 2 ? pick(tx(SHIFTS, SHIFTS_EN)[span], seed)?.(Math.round(shifts), Math.round(use.ms / HOUR)) : pick(tx(TITLES, TITLES_EN)[span][level] ?? [], seed)
  const [zh, en] = quip([...before(uses, from, isWeek), [from, use] as const].map(([at, u]) => factsOf(at, u, isWeek)))
  return {
    level,
    title: title ?? '',
    said: tx(`一共干了 ${hours(use.ms)}，处理了 ${tokensOf(use.tokens)} token`, `${hours(use.ms)} of work, ${shortNumber(use.tokens)} tokens`),
    line: tx(zh, en),
  }
}
