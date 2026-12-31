import type { EngineInterface } from 'claude-code'

import type { Past } from '../types'
import { wx } from './lang'
import { daysApart, isOffRecord, shiftDay, spoken, tag } from './text'

/**
 * 补记最近几天的对话：装上以前聊过的，或者有几天没开着插件时聊的。
 * 只读 Claude Code 自己存在这台电脑上的对话文件，而且本人点了才读。这个文件管读、分批、算大约要用多少额度，和把模型的回答读回来；
 * 存成速记、画按钮在 register.tsx。
 */

/** 往回看几天，连今天在内。补写日记也是看这么多天，正好都写得出来。 */
export const PAST_DAYS = 7
/** 刚聊的先不看：可能还没聊完，而且插件这会儿开着，自己会记。 */
const FRESH_MS = 600_000
/** 最后一轮一直没说完的：几个钟头里可能还在做，再久就是停在那儿了。 */
const BUSY_MS = 6 * 3_600_000
export const NO_PAST: Past = { step: 'idle', chats: 0, turns: 0, share: null, at: 0, of: 0, made: 0, isStopping: false, said: '' }

/* ---------- 读对话文件 ---------- */

/** 对话文件里用得上的一行：me 是本人说的（isNew 是另起一轮，不是的话就是中途插的话、选择题里选的），ai 是 AI 说的或者做的（isLast 是这一轮说完了）。used 是这一次请求折合用掉多少，id 相同的只算一次。 */
export type Row = { who: 'me' | 'ai'; at: number; text: string; cwd: string; isNew: boolean; isLast: boolean; isTold: boolean; id: string; used: number }

/** 输入每一百万个字符块大约几美元，和命中缓存时打几折。只用来比大小，算出占这几天用量的几分之几，不给人看价钱。 */
const PRICES: [RegExp, number, number][] = [[/fable|mythos/i, 8, 0.025], [/opus/i, 4, 0.05], [/sonnet/i, 2, 0.05], [/haiku/i, 0.5, 0.1]]
const priceOf = (model: string) => PRICES.find(([name]) => name.test(model)) ?? ([/./, 4, 0.05] as const)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
/** 输出的价钱是输入的五倍，写进缓存的是一倍多到两倍。 */
const usedBy = (model: string, u: any) => {
  const [, price, hit] = priceOf(model)
  const long = num(u?.cache_creation?.ephemeral_1h_input_tokens)
  return price * (num(u?.input_tokens) + 2 * long + 1.25 * Math.max(0, num(u?.cache_creation_input_tokens) - long) + hit * num(u?.cache_read_input_tokens) + 5 * num(u?.output_tokens))
}

const textIn = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.filter(x => x?.type === 'text').map(x => String(x.text ?? '')).join('\n') : ''
const isHuman = (origin: any) => origin === undefined || origin === null || origin.kind === 'human'

/** 一个对话文件多半是工具的输出和图片，动辄几百兆：先看字面，用不上的行不去解析。 */
const isWorth = (line: string) =>
  !/^\{"type":"(?!user"|assistant"|attachment")/.test(line) &&
  (line.includes('"type":"assistant"') || line.includes('"queued_command"') || (line.includes('"type":"user"') && (!line.includes('"type":"tool_result"') || line.includes('"answers":{'))))

/** 读一行，用不上的是 null。子任务里的、系统塞进来的、程序自动开的对话，都不算本人说的话。report 是插件自己那个工具的名字：调用过它的那一轮，当时已经判断过要不要记。 */
export const readRow = (line: string, report: string): Row | null => {
  if (!isWorth(line)) return null
  let d: any
  try {
    d = JSON.parse(line)
  } catch {
    return null
  }
  const at = Date.parse(d?.timestamp ?? '')
  if (Number.isNaN(at) || d.isSidechain === true || d.isMeta === true || d.isCompactSummary === true || d.isApiErrorMessage === true || /^sdk/.test(d.entrypoint ?? '')) return null
  const row: Row = { who: 'me', at, text: '', cwd: String(d.cwd ?? ''), isNew: false, isLast: false, isTold: false, id: '', used: 0 }
  if (d.type === 'assistant') {
    const said = d.message
    const isTold = Array.isArray(said?.content) && said.content.some((x: any) => x?.type === 'tool_use' && x.name === report)
    return { ...row, who: 'ai', text: textIn(said?.content).trim(), isLast: said?.stop_reason === 'end_turn', isTold, id: String(said?.id ?? ''), used: usedBy(String(said?.model ?? ''), said?.usage) }
  }
  if (d.type === 'attachment') {
    const a = d.attachment
    const text = a?.type === 'queued_command' && isHuman(a.origin) && (a.commandMode ?? 'prompt') === 'prompt' ? spoken(textIn(a.prompt)) : ''
    return text === '' ? null : { ...row, text }
  }
  if (d.type !== 'user') return null
  // 选择题：本人点了哪个，也是拍板
  const picked = d.toolUseResult?.answers
  if (typeof picked === 'object' && picked !== null) {
    const text = Object.entries(picked).map(([asked, chosen]) => `${wx('（AI 问）', '(asked by the AI) ')}${asked}\n${wx('（我选）', '(my answer) ')}${String(chosen)}`).join('\n')
    return text === '' ? null : { ...row, text }
  }
  const content = d.message?.content
  if (!isHuman(d.origin) || (Array.isArray(content) && content.some((x: any) => x?.type === 'tool_result'))) return null
  const text = spoken(textIn(content))
  return text === '' ? null : { ...row, text, isNew: true }
}

/** 一轮：本人说的几句话，和 AI 这一轮说完时的回复（后台的事做完了又接着说的，都在内）。from 是本人开口的时刻，to 是 AI 说完的时刻，next 是下一轮开口的时刻；key 认得出是同一轮，对话分了岔、复制成两份也一样。 */
export type Turn = { session: string; key: string; from: number; to: number; next: number; asks: string[]; replies: string[]; folder: string; isTold: boolean; isOver: boolean }

/** 把一个对话文件的行一行行喂进来，攒成一轮一轮；早于 since 的不留。used 是 since 以来一共用掉多少。 */
export const turnReader = (session: string, since: number, report: string) => {
  const turns: Turn[] = []
  const billed = new Map<string, number>()
  let folder = ''
  let loose = ''
  let open: Turn | null = null
  const close = (next: number) => {
    if (open === null) return
    open.next = next
    // 被打断的那一轮，没有说完的回复，就用它最后说的那句
    if (open.replies.length === 0 && loose !== '') open.replies.push(loose)
    if (open.replies.length > 0 && open.to >= since) turns.push(open)
    open = null
  }
  const see = (line: string) => {
    const row = readRow(line, report)
    if (row === null) return
    if (row.at >= since && row.used > 0) billed.set(row.id === '' ? `${row.at}` : row.id, row.used)
    if (row.who === 'me') {
      if (folder === '') folder = row.cwd
      // AI 还没开口本人又说了一句，还是同一轮
      if (row.isNew && open !== null && (open.replies.length > 0 || loose !== '')) close(row.at)
      if (open === null) {
        if (!row.isNew) return
        open = { session, key: tag(`${row.at}${row.text}`), from: row.at, to: row.at, next: Infinity, asks: [], replies: [], folder, isTold: false, isOver: false }
        loose = ''
      }
      if (!open.asks.includes(row.text)) open.asks.push(row.text)
      return
    }
    if (open === null) return
    open.isTold ||= row.isTold
    if (row.text === '') return
    open.to = row.at
    open.isOver = row.isLast
    if (row.isLast) open.replies.push(row.text)
    else loose = row.text
  }
  return { see, done: () => (close(Infinity), { turns, used: [...billed.values()].reduce((a, b) => a + b, 0) }) }
}

/** 引擎一次最多给 4 MiB。 */
const CHUNK = 4 * 1024 * 1024
const bytesOf = (text: string) => new TextEncoder().encode(text).length
/**
 * 一段一段读一个大文件，一行一行交给 see。每次从一行的开头读起，读到的最后半行留给下一次。
 * 一行比一次能读的还长，多半是一张大图，整行跳过；接着读时开头可能切在一个字中间，切坏的每个字节读出来是一个替换符，算位置时要扣掉。
 */
export async function eachLine($: EngineInterface, path: string, size: number, see: (line: string) => void) {
  let at = 0
  let isInside = false
  while (at < size) {
    const text = await $.fs.read(path, { offset: at, length: Math.min(CHUNK, size - at) })
    const end = text.lastIndexOf('\n')
    if (end < 0) {
      isInside = true
      at += CHUNK
      continue
    }
    const whole = text.slice(0, end)
    const lines = whole.split('\n')
    const broken = isInside ? (/^\uFFFD*/.exec(text)?.[0].length ?? 0) : 0
    if (isInside) lines.shift()
    isInside = false
    lines.forEach(see)
    at += bytesOf(whole) + 1 - 2 * broken
  }
}

/** 最近几天的全部对话，按文件一个个读。home 是 Claude 放设置的那个文件夹，对话在它的 projects 下面，一个项目一个文件夹。 */
export async function readChats($: EngineInterface, home: string, since: number, report: string) {
  const turns: Turn[] = []
  let used = 0
  const root = `${home}/projects`
  for (const project of await $.fs.list(root)) {
    if (project.kind === 'file') continue
    for (const f of await $.fs.list(`${root}/${project.name}`).catch(() => [])) {
      if (f.kind !== 'file' || !f.name.endsWith('.jsonl') || f.mtimeMs < since) continue
      const reader = turnReader(f.name.slice(0, -'.jsonl'.length), since, report)
      // 有一个读不出来，不耽误别的
      await eachLine($, `${root}/${project.name}/${f.name}`, f.size, reader.see).catch(() => {})
      const got = reader.done()
      turns.push(...got.turns)
      used += got.used
    }
  }
  return { turns, used }
}

/* ---------- 挑出还没记过的，分成几批 ---------- */

const DAY_MS = 86_400_000
/** 时刻和本地的日期、时间互相换。at 是现在的本地时间（2026-12-31 17:42），ms 是同一刻的毫秒数。 */
export const clockOf = (at: string, ms: number) => {
  const [today = '', time = ''] = at.split(' ')
  const minutesOf = (t: string) => t.split(':').map(Number).reduce((h, m) => h * 60 + m, 0)
  const midnight = Math.floor(ms / 60_000) * 60_000 - minutesOf(time) * 60_000
  return {
    today,
    midnight,
    msOf: (day: string, t: string) => midnight - daysApart(day, today) * DAY_MS + minutesOf(t) * 60_000,
    read: (then: number) => {
      const minutes = Math.floor((then - midnight) / 60_000)
      const by = Math.floor(minutes / 1440)
      const left = minutes - by * 1440
      return { day: shiftDay(today, by), time: `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` }
    },
  }
}
export type Clock = ReturnType<typeof clockOf>
/** 从哪一刻看起：连今天在内的 PAST_DAYS 天。 */
export const sinceOf = (clock: Clock) => clock.midnight - (PAST_DAYS - 1) * DAY_MS

/** 记过的那些：哪个会话、什么时刻。 */
export type Noted = { session: string; at: number }
/**
 * 还没记过的那几轮，从早到晚。去掉：当时插件已经判断过的、那一轮里已经有记录的、以前补记时看过的、本人说了别记的、刚聊的和还没说完的。
 */
export const missing = (turns: readonly Turn[], noted: readonly Noted[], seen: readonly string[], now: number) => {
  const [had, bySession] = [new Set(seen), new Map<string, number[]>()]
  for (const x of noted) bySession.set(x.session, [...(bySession.get(x.session) ?? []), x.at])
  const minute = (ms: number) => Math.floor(ms / 60_000) * 60_000
  return [...turns].sort((a, b) => a.from - b.from).filter(t => {
    if (had.has(t.key)) return false
    // 同一轮在两个文件里各有一份的，只留一份
    had.add(t.key)
    return !t.isTold && !t.asks.some(isOffRecord) && now - t.to >= (t.isOver || t.next !== Infinity ? FRESH_MS : BUSY_MS) &&
      !(bySession.get(t.session) ?? []).some(at => at >= minute(t.from) && at < Math.max(minute(t.next), minute(t.from) + 60_000))
  })
}

/** 一批：同一个文件夹里的几段对话，一次交给模型看。 */
export type Pack = { folder: string; turns: Turn[]; text: string }
const PACK = { chars: 36_000, turns: 30 } as const
/** 长的只留头尾：结论多半在开头，停在哪多半在末尾。 */
const ends = (text: string, most: number) => {
  const s = text.trim()
  return s.length <= most ? s : `${s.slice(0, Math.round(most * 0.75))}\n……\n${s.slice(-Math.round(most * 0.25))}`
}
const turnText = (t: Turn) => {
  const last = t.replies.at(-1) ?? ''
  return [
    `${wx('本人：', 'User: ')}${ends(t.asks.join('\n'), 3000)}`,
    ...t.replies.slice(-4, -1).map(x => `${wx('AI 中间的回复：', 'AI, along the way: ')}${ends(x, 500)}`),
    `${wx('AI 最后的回复：', "AI's final reply: ")}${ends(last, 2200)}`,
  ].join('\n')
}
/** 分批：一个文件夹里的放一起，同一段对话的连着放；太长了就另起一批。先聊的先补，后面的才对得上前面起的名字。 */
export const packsOf = (turns: readonly Turn[], clock: Clock): Pack[] => {
  const packs: Pack[] = []
  for (const folder of new Set(turns.map(t => t.folder))) {
    const here = turns.filter(t => t.folder === folder)
    let mine: { t: Turn; text: string }[] = []
    let size = 0
    const flush = () => {
      if (mine.length === 0) return
      let session = ''
      let chats = 0
      const text = mine.flatMap(({ t, text }, i) => {
        const { day, time } = clock.read(t.to)
        if (t.session !== session) chats++
        const head = t.session === session ? [] : [wx(`\n【对话 ${chats}】`, `\n[Conversation ${chats}]`)]
        session = t.session
        return [...head, `${wx(`【第 ${i + 1} 轮】`, `[Turn ${i + 1}] `)}${day} ${time}`, text]
      }).join('\n')
      packs.push({ folder, turns: mine.map(x => x.t), text })
      mine = []
      size = 0
    }
    for (const session of new Set(here.map(t => t.session))) {
      for (const t of here.filter(x => x.session === session)) {
        const text = turnText(t)
        if (size + text.length > PACK.chars || mine.length >= PACK.turns) flush()
        mine.push({ t, text })
        size += text.length
      }
    }
    flush()
  }
  return packs.sort((a, b) => (a.turns[0]?.from ?? 0) - (b.turns[0]?.from ?? 0))
}

/** 一段字大约多少字符块：汉字一个多一点，英文三四个字母一个。 */
const tokensIn = (text: string) => {
  const han = text.match(/[\u3000-\u9fff\uff00-\uffef]/g)?.length ?? 0
  return han * 1.1 + (text.length - han) * 0.3
}
/** 一批要另外带上的规矩和事项清单，和它大约想多少、写多少；补完以后，一天的日记、一件事的事项页和周记，大约用多少。都折成输入。 */
const EACH = { pack: 5_000 + 5 * 5_000, day: 10_000, topic: 15_000 } as const
/** 补记这一趟，连后面写日记、周记、事项页，大约用掉这几天用量的几分之几。这几天没有用量可比就是 null。 */
export const shareOf = (packs: readonly Pack[], clock: Clock, model: string, used: number): number | null => {
  if (used <= 0) return null
  const turns = packs.flatMap(p => p.turns)
  const days = new Set(turns.map(t => clock.read(t.to).day)).size
  const topics = Math.min(12, Math.ceil(turns.length / 8))
  const all = packs.reduce((n, p) => n + tokensIn(p.text) + EACH.pack, 0) + days * EACH.day + topics * EACH.topic
  return (all * priceOf(model)[1]) / used
}

/* ---------- 把模型的回答读回来 ---------- */

export type PastNote = { turn: Turn; title: string; matter: string; item: string; names: unknown; changed: unknown; lines: { text: string; link: string; label: string }[] }
/** 读不出来是 null；一条都没有是空数组。轮次对不上的不要。 */
export const parsePast = (raw: string, pack: Pack): PastNote[] | null => {
  try {
    const { notes } = JSON.parse(/\{[^]*\}/.exec(raw)?.[0] ?? '') as { notes?: unknown }
    if (!Array.isArray(notes)) return null
    const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    return notes.flatMap((x: any) => {
      const turn = pack.turns[Number(x?.turn) - 1]
      const lines = (Array.isArray(x?.lines) ? x.lines : []).map((l: any) => (typeof l === 'string' ? { text: l.trim(), link: '', label: '' } : { text: text(l?.text), link: text(l?.link), label: text(l?.label) })).filter((l: { text: string }) => l.text !== '').slice(0, 3)
      return turn === undefined || lines.length === 0 ? [] : [{ turn, title: text(x.title), matter: text(x.matter), item: text(x.item), names: x.names, changed: x.changed, lines }]
    })
  } catch {
    return null
  }
}

/** 补记到哪了，存在记录文件夹里：at 是最近一次补记的那天，off 是本人说不用；seen 是看过的那几轮，再点一次不用从头看。 */
export type PastFile = { at: string; seen: string[] }
export const readPastFile = (raw: string): PastFile => {
  try {
    const o = JSON.parse(raw) as Partial<PastFile>
    return { at: typeof o.at === 'string' ? o.at : '', seen: Array.isArray(o.seen) ? o.seen.filter(x => typeof x === 'string') : [] }
  } catch {
    return { at: '', seen: [] }
  }
}
/** 存得下好几个月的，再早的反正也不会再看。 */
export const pastFileText = ({ at, seen }: PastFile) => `${JSON.stringify({ at, seen: [...new Set(seen)].slice(-4000) })}\n`
