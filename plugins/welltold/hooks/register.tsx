import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderInput } from 'claude-code'

import type { Drafting, Brief, Card, CardLine, CardLink, CostRow, Entry, Log, LogView, Matter, Name, Order, Page, Past, Run, Spot, Step, Week, Use, WeekPart } from '../types'
import { MORE_DRAFTS, MORE_FILES, MORE_PAGES, MORE_TABS, NO_MORE, isFullEdition } from './edition'
import { at as inLibrary, langNow, langOf, many, rehome, rehomeLinks, setLang, setWriting, tx, writingNow, writingOf, wx } from './lang'
import type { Lang } from './lang'
import { LOGO } from './logo'
import { MOODS } from './moods'
import { drawAccount, drawMoreTab, drawTopic, haltNow, isPaging, loadMore, nowOf, parsePage, relistPages, soonMore, startMore, writePage } from './more'
import { groundOf, paint } from './paint'
import type { Look } from './paint'
import { NO_PAST, PAST_DAYS, clockOf, missing, packsOf, parsePast, pastFileText, readChats, readPastFile, shareOf, sinceOf } from './past'
import type { Pack, PastFile, PastNote } from './past'
import { compose, penBrief, penWeek } from './pen'
import { savePicture } from './picture'
import { PAST_RULES, REPORT_GUIDE, REPORT_REMINDER, RULES, indexGuide, matterList, nameList, parseVerdict } from './prompt'
import { addToTemplate, belongsTo, briefCover, briefFile, cleanChanged, cleanNames, cleanTalk, costBrief, costLine, costOf, costsOf, costText, dayHead, dayLabel, daysApart, digestRows, dropTalks, fixedLabel, fixedNote, gather, HARNESS, hasTold, headOf, indexFile, isDue, isHigh, isListHere, isNear, isOffRecord, isSettledIn, isStale, isUnsorted, itemsOf, knownNames, leaks, leftOver, listFile, logHead, logLine, matchName, mattersHere, mattersOf, mergeDays, moneyText, moveTo, nameOf, namesFile, newestFirst, pageName, parseBrief, parseCosts, parseDay, parseOrder, parseTemplate, parseWeek, plain, proofOf, recentMatters, recordOf, replaceRecord, requestOf, sameName, settled, settledTitle, shiftDay, shortDay, spanWithYear, spanOf, splitFiled, stepText, storyCover, strayNumbers, tag, tailOf, talkOf, talkTitle, weekCover, weekdayOf, weekFile, weekId, weekLabel, weekName, weekOf, weekRows, wholeText, withOption, withoutNumbers, withTalks } from './text'
import { PAST_RULES_EN, REPORT_GUIDE_EN, REPORT_REMINDER_EN, RULES_EN } from './rules-en'
import { fun, levelName, msByDay, parseUses, sumUse } from './usage'

const DOC = 'welltold-doc'
const LOG = 'welltold-log'
/** 客服邮箱，和网站上写的一样。 */
const SUPPORT = 'support@welltold.mimimigu.com'
/** 侧边栏的名字就是产品名：中文叫讲得不错，英文叫 welltold。 */
const logTitle = () => tx('讲得不错', 'welltold')
const DECISION = /决定|改成|改为|采用|先别|先不|暂缓|暂停|取消|更正|纠正|说反|说错|搞错|不对|不再|不用|别再|不要|就按|都重要|都挺重要|定了|instead|correction|hold off|\b(?:let['’]?s (?:go|use|do|keep|drop|skip)|go (?:with|ahead)|stick with|switch(?:ed)? to|change (?:it|that|this) to|never ?mind|cancel|scrap (?:it|that|the)|drop (?:it|that|the)|don['’]?t (?:use|do|add|change|touch|include|send)|no longer|not (?:right|what i)|that['’]?s wrong|approved?|(?:i['’]?ve |we )?decided|agreed|(?:looks|sounds) good|ship it|on hold)\b/i
/** 强调色用主题里 Claude 自己的陶土色，和标志一个颜色，深色浅色下都看得清。 */
export const ACCENT = 'claude'
/** 最要紧的那个按钮用的底色：比陶土色深一点，白字才看得清。 */
export const MAIN = '#b5532f'
/** 图里“有进展”用的灰：不深不浅，深色浅色下都看得清。 */
const CALM = '#949c97'
/** 一组半透明的暖灰，浅色、深色底上都看得清：隔行的淡底，格子图里的空格和还没到的格子，选中的那一块，卡片的边，两天之间的连线，还没到的日期。 */
export const SOFT = { band: 'rgba(128,120,108,.085)', track: 'rgba(128,120,108,.11)', picked: 'rgba(128,120,108,.15)', edge: 'rgba(128,120,108,.24)', line: 'rgba(128,120,108,.4)', ahead: 'rgba(128,120,108,.045)', future: 'rgba(128,120,108,.95)', none: 'rgba(0,0,0,0)' }
/** 小箭头。字体里的那几个箭头太小，看不清，所以自己画；灰色取中间值，深色浅色下都看得见。 */
const arrow = (path: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path d="${path}" fill="none" stroke="#8c867c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const ARROWS = { left: arrow('M7.5 2.5 4 6l3.5 3.5'), right: arrow('M4.5 2.5 8 6 4.5 9.5'), down: arrow('M2.5 4.5 6 8l3.5-3.5') }
const ARROW_TEXT = { left: '‹', right: '▸', down: '▾' }
/** 一行字大概占多少格：桌面版的一个汉字约 1.65 格，终端里正好两格。 */
const wideOf = (text: string, isCells: boolean) => [...text].reduce((n, c) => n + ((c.codePointAt(0) ?? 0) > 0x2e7f ? (isCells ? 2 : 1.65) : isCells ? 1 : 0.95), 0)
/** 一处最多摆多少条速记；更早的不悄悄丢掉，写明还有几条、在哪看。 */
export const ROWS_MOST = 100
/** 侧边栏最多摆多少条。索引不受这个限制，始终读全部。 */
const LOG_MOST = 5000
/** 会话一开，回头补写最近几天里没写成的日记。 */
const BRIEF_BACK = 7
/** 会话一开，回头补写最近几周里没写成的周记，连这一周算在内。 */
const WEEK_BACK = 4
/** 会话开着的时候，隔多久看一遍有没有该写的。只比指纹，不请模型。 */
const TEND_MS = 60_000
const BARS = '▁▂▃▄▅▆▇█'
const REPORT = 'mcp__welltold__report'

const cards = atom({ plugin: 'welltold', key: 'cards' } as const, [], { shape: 'card-2' })
const judged = atom({ plugin: 'welltold', key: 'judged' } as const, [])
const CHATS = { plugin: 'welltold', key: 'chats' } as const
const chats = atom(CHATS, [])
const doc = atom({ plugin: 'welltold', key: 'doc' } as const, null)
const runs = atom({ plugin: 'welltold', key: 'runs' } as const, [])
const log = atom({ plugin: 'welltold', key: 'log' } as const, { today: '', session: '', base: '', isThere: true, entries: [], talks: [], order: { matters: [] }, briefs: [], catalog: [], pages: [], weeks: [], costs: {}, uses: {}, past: '', more: NO_MORE }, { shape: 'log-20' })
const drafting = atom({ plugin: 'welltold', key: 'drafting' } as const, { busy: [], failed: [] }, { shape: 'drafting-1' })
const view = atom({ plugin: 'welltold', key: 'view' } as const, { tab: 'day', week: '', day: '', open: '', matter: '', item: '' }, { shape: 'view-3' })
/** 别的文件要读要改的，从这三个走：引擎只认写在同一个文件里的 atom。 */
export async function logNow($: EngineInterface) {
  return read($, log)
}
export async function draftNow($: EngineInterface) {
  return read($, drafting)
}
export async function setDraft($: EngineInterface, change: (d: Drafting) => Drafting) {
  await update($, drafting, change)
}
/** 配置改过，画面要跟着重画：真正用的是上面的 prefs，这里只是让画面知道变了。 */
const chosen = atom({ plugin: 'welltold', key: 'chosen' } as const, '', { shape: 'chosen-2' })
const moving = atom({ plugin: 'welltold', key: 'moving' } as const, { isOpen: false, isBusy: false, said: '' }, { shape: 'moving-1' })
/** 用量卡片存成图片存到哪了，只有正在存、刚存过的那一张。 */
const saving = atom({ plugin: 'welltold', key: 'saving' } as const, { name: '', step: 'idle', said: '' }, { shape: 'saving-1' })
/** 补记最近几天的对话，走到哪了。 */
const past = atom({ plugin: 'welltold', key: 'past' } as const, NO_PAST, { shape: 'past-1' })
/** 改记录放在哪时，框里正打着的字。 */
let typed = ''
let seq = 0
/** 填进上下文的两段（现有的事项、这个文件夹里干过的事），和它们是给哪个文件夹写的。 */
let told: { folder: string; matters: string; index: string } | null = null
/** 有什么变了，这两段下次要照新的重写。 */
export const forgetTold = () => { told = null }
/** 主会话这一轮有没有自己汇报过；汇报过，回复交完后就不再去后台补写。 */
let hasReported = false
/** 本地的全部进展，从早到晚。侧边栏的状态里放的是它最近的一部分。 */
export let whole: Entry[] = []
/** 谈过、还没定的那几句“谈到哪了”，从早到晚。日记、周记、洞察都不看它，只在按天、按事项和目录里露一句。 */
export let talks: Entry[] = []
/** 两样都算：对名字、对编号的时候用。 */
const everything = () => [...whole, ...talks]

/** 账上的全部，从早到晚。 */
let ledger: CostRow[] = []
/** 每天实际用了多少，从同一批账里算。 */
let uses: Record<string, Use> = {}
/** 还没记到账上的：上次记账时这个会话一共折合多少（null 是还不知道）、AI 干活的起止时刻、token 数，和这一轮记下的那条速记。 */
let spent: number | null = null
let spans: [number, number][] = []
let tokens = 0
let noted = ''
/** 上次记账是什么时刻：在它之前的时间已经算过。 */
let clockedTo = 0

/** 本人在配置页选的四样：写东西用哪个模型，界面用哪种语言（没选过是 auto，照系统语言），侧边栏亮还是暗，存成的图片上写不写网址。模型默认用写得最好的。 */
type Prefs = { model: string; language: 'auto' | Lang; look: Look; address: boolean }
const PREFS: { [K in keyof Prefs]: readonly Prefs[K][] } = { model: ['opus', 'sonnet', 'haiku', 'fable'], language: ['auto', 'zh', 'en'], look: ['auto', 'light', 'dark'], address: [true, false] }
export let prefs: Prefs = { model: 'opus', language: 'auto', look: 'auto', address: true }
/** 设置里写的不认识，就用默认的。 */
const prefsOf = (options: Readonly<Record<string, unknown>>): Prefs => {
  const one = <K extends keyof Prefs>(key: K): Prefs[K] => PREFS[key].find(v => v === options[key]) ?? (PREFS[key][0] as Prefs[K])
  return { model: one('model'), language: one('language'), look: one('look'), address: one('address') }
}

/** 配置项：本地记录的文件夹，和要不要记计时。 */
let library = '~/welltold'
let isTracing = false
/** 本人写的路径：去掉两头的空格、引号和末尾的斜杠，~ 换成个人目录。 */
const fullPath = async ($: EngineInterface, path: string) =>
  path.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/^~(?=\/|$)/, (await $.env.get('HOME')) ?? '~').replace(/(?<=.)\/+$/, '')
export async function root($: EngineInterface) {
  return fullPath($, library)
}
/** 文件夹在，或者至少它的上一级在（第一次用，还没建）。都不在，多半是外接硬盘没接上：这时不写，更不照着路径另建一个空的。 */
const isReachable = async ($: EngineInterface, folder: string) =>
  (await $.fs.exists(folder).catch(() => false)) || (await $.fs.exists(folder.slice(0, folder.lastIndexOf('/')) || '/').catch(() => false))
const gone = (folder: string) => tx(`找不到记录文件夹 ${folder}，可能是外接硬盘没接上，或者文件夹被移走了`, `Can't find the notes folder ${folder}. The external drive may be unplugged, or the folder was moved`)

/** 系统用的是哪种语言，问过一次就记着。Mac 问系统设置，别的看环境变量，Windows 再查注册表；都问不到是空的，当英文。 */
let system: string | null = null
const systemOf = async ($: EngineInterface) => {
  const run = (argv: string[]) => $.process.run(argv).then(r => r.stdout.trim(), () => '')
  return (system ??= (await run(['/usr/bin/defaults', 'read', '-g', 'AppleLanguages'])) || (await $.env.get('LC_ALL')) || (await $.env.get('LANG')) || (/REG_SZ\s+(\S+)/.exec(await run(['reg', 'query', 'HKCU\\Control Panel\\International', '/v', 'LocaleName']))?.[1] ?? ''))
}
/** 库里头一层有哪些文件夹。Notes 这个名字谁都会用：里面没有插件写的速记，就当它不在，免得把本人自己的笔记当成英文库。 */
const insideOf = async ($: EngineInterface, base: string) => {
  const inside = (await $.fs.list(base).catch(() => [])).map(f => f.name)
  if (!inside.includes('Notes')) return inside
  for (const f of await daysIn($, `${base}/Notes`)) if (/<!-- welltold\b/.test(await $.fs.read(f.path).catch(() => ''))) return inside
  return inside.filter(x => x !== 'Notes')
}
/** 写作语言已经照库里有的速记定下了。全新的库、盘没接上的库还定不下，先照本人挑的语言，没挑过照系统语言；每次读记录、记东西之前再看一眼。 */
let isWritingSet = false
const setWritingFor = async ($: EngineInterface, base: string) => {
  if (isWritingSet) return
  const [had, inside] = [writingNow(), await insideOf($, base)]
  setWriting(writingOf(inside, prefs.language === 'auto' ? await systemOf($) : prefs.language))
  isWritingSet = inside.includes(inLibrary('notes'))
  if (writingNow() !== had) told = null
}

/**
 * 这个会话在哪个文件夹里干活：记录里带上它，目录只列和它有关的事。命令行里临时 cd 到别处不算。
 * 每次现问，不能只在会话启动时记一次：桌面版会先在一个临时文件夹里把会话备好，本人选了文件夹才搬过去。
 */
const folderOf = async ($: EngineInterface) => $.session.root().catch(() => $.session.cwd())

/** 记一行计时或判断；没开记录就什么都不写。 */
const trace = async ($: EngineInterface, line: object) => {
  if (!isTracing) return
  await rewrite($, `${await root($)}/.welltold/trace.jsonl`, before => before + JSON.stringify(line) + '\n')
}

/** 改写一个文件：读出、改好、写回；中途被别人改了就重来。 */
export async function rewrite($: EngineInterface, path: string, change: (before: string) => string) {
  for (let i = 0; i < 4; i++) {
    const isThere = await $.fs.exists(path)
    const version = isThere ? ((await $.fs.stat(path)).version ?? 0) : 0
    const before = isThere ? await $.fs.read(path) : ''
    const { isSet } = await $.fs.write(path, change(before), { ifVersion: version })
    if (isSet) return
  }
  throw new Error(tx('有别的程序一直在改这个文件', 'another program keeps changing this file'))
}

const isOthers = (file: string) => file.trim() !== '' && !/<!-- (?:Generated by )?welltold\b/.test(file)
export const notOurs = () => wx('已经有一份同名文件，不是 welltold 写的，没有覆盖', "a file with this name already exists and welltold didn't write it, so it was left alone")
/** 要生成的那个文件，位置是不是已经被一份不是插件写的同名文件占着。先看一眼，免得白请模型写一遍。 */
export async function isTaken($: EngineInterface, path: string) {
  return (await $.fs.exists(path)) && isOthers(await $.fs.read(path))
}
/** 整份重写一个由插件生成的文件；那里是别人写的同名文件，就不盖。 */
export async function replace($: EngineInterface, path: string, file: string) {
  await rewrite($, path, before => {
    if (isOthers(before)) throw new Error(`${notOurs()}${wx('：', ': ')}${path}`)
    return file
  })
}
/** 和现在的内容一样就不写，免得同步软件和别的会话白忙一场。 */
const refresh = async ($: EngineInterface, path: string, file: string) => {
  if (!(await $.fs.exists(path)) || (await $.fs.read(path)) !== file) await replace($, path, file)
}

export async function now($: EngineInterface) {
  return (await $.process.run(['date', '+%Y-%m-%d %H:%M'])).stdout.trim()
}

/** 把一段汇报做成卡片，追加到当天的本地记录里；key 让编号不重复。 */
const keep = async ($: EngineInterface, at: string, key: string, answer: string, title: string, lines: CardLine[], matter = '', item = '', names: Name[] = [], changed: Step[] = [], call = '', isTalk = false) => {
  const base = await root($)
  if (!(await isReachable($, base))) throw new Error(`${gone(base)}${wx('。请在回复里告诉本人', '. Tell the user in your reply')}`)
  const [day = '', time = ''] = at.split(' ')
  const session = await $.session.id()
  const card: Card = {
    id: `${day.replaceAll('-', '')}${time.replace(':', '')}-${tag(session + ':' + key)}`,
    answer,
    title,
    time,
    lines,
    file: `${base}/${inLibrary('notes')}/${day.slice(0, 4)}/${day}.md`,
    ...(matter === '' ? {} : { matter }),
    ...(matter === '' || item === '' ? {} : { item }),
    ...(names.length === 0 ? {} : { names }),
    ...(changed.length === 0 ? {} : { changed }),
    ...(call === '' ? {} : { call }),
    folder: await folderOf($),
    ...(isTalk ? { isTalk } : {}),
  }
  await rewrite($, card.file, before => {
    if (before.includes(`<!-- welltold ${card.id} `)) return before
    // 当天这件事以前留的“谈到哪了”，换成现在这条
    const file = dropTalks(before, day, card)
    return `${file === '' ? `${dayHead(day)}\n` : file}\n${recordOf(card, session)}\n`
  })
  // 主会话自己记的，这一轮还没完，等这一轮结束再记账；后台补写的，这一轮的账已经记过，补一行说明它属于这一条
  // “谈到哪了”会被后来的换掉，不挂账：这一轮的花费算到这个会话接下来定下的那条头上
  if (isTalk) void 0
  else if (call !== '') noted = card.id
  else void charge($, card.id)
  // 模板没留成不耽误记进展
  await leaveEntry($, matter, item, day, title).catch(() => {})
  void load($).catch(() => {})
  tendSoon($, day)
  if (!isTalk) soonMore($)
  return card
}

/** 正事谈了、什么都还没定：留一句“谈到哪了”。当天这件事已经有定下来的，就不留。返回记下的那条，没留是 null。 */
const keepTalk = async ($: EngineInterface, at: string, key: string, said: string, matter: string, item: string, names: Name[], call = ''): Promise<Card | null> => {
  const day = at.split(' ')[0] ?? ''
  const path = `${await root($)}/${inLibrary('notes')}/${day.slice(0, 4)}/${day}.md`
  if ((await $.fs.exists(path)) && isSettledIn(await $.fs.read(path), day, { matter, item })) return null
  return keep($, at, key, '', talkTitle(said), [{ text: said, link: null }], matter, item, names, [], call, true)
}

/** 汇报是在旁支里写的，主会话看不到：原样告诉它，本人说哪句不对，它才接得上。 */
const tellAgent = async ($: EngineInterface, card: Card, intro: string) => {
  const text = [
    intro,
    ...card.lines.map((l, i) => `${i + 1}. ${l.text}`),
    wx(
      `本人说汇报里哪句不对、不准时，先在回复里说清楚，再调用 welltold 的 correct 工具改正那一句，汇报编号是 ${card.id}。本人的本地记录会跟着改。`,
      `If the user says one of these is wrong or inaccurate, set it straight in your reply first, then fix it with welltold's correct tool. The id of this report is ${card.id}. Their local notes change with it.`,
    ),
  ].join('\n')
  await $.session.append({ message: { type: 'user', name: 'welltold.report', content: [{ type: 'text', text }], data: { id: card.id } } })
}

type Told = { remember?: unknown; show?: unknown; reason?: unknown; title?: unknown; matter?: unknown; item?: unknown; names?: unknown; changed?: unknown; lines?: unknown; talk?: unknown }

/** 在这个文件夹里记过的名字。别处的不提，免得给一家干活时看到另一家的事。 */
const namesHere = (folder: string) => knownNames(everything().filter(x => isNear(x.folder, folder)))
/** AI 填的名字，对上记录里已有的写法。 */
const namesHeard = (given: unknown, matter: string, item: string) => cleanNames(given, everything().flatMap(x => x.names.map(n => n.name)), [matter, item])

/** 记完以后告诉主会话接着写回复。写在工具调用前面的话可能被平台缩掉，所以刚才写过也要重新写全。 */
const goOn = () => wx(
  '现在把给本人的回复完整写出来，放在这一轮最后，后面不再调用工具；刚才写在这次调用前面的话，本人可能看不到。回复里不用提记录这件事。',
  "Now write your full reply to the user, last in this turn, with no tool calls after it. They may not have seen anything you wrote before this call. Don't mention saving notes in the reply.",
)

const hasSecret = () => wx('要记的话里有疑似密码或密钥，去掉以后再调用一次。', 'What you want to save seems to contain a password or key. Take it out and call again.')
const notHeard = (stray: readonly string[]) => wx(`这些数字在对话里找不到：${stray.join('、')}。改成对话里的写法，或者去掉，再调用一次。`, `These numbers are not in the conversation: ${stray.join(', ')}. Write them the way they appear there, or leave them out, and call again.`)

/** 主会话写最后那段回复之前自己调用 report：核对，只留定下来的，记到本地。要显示的那张等回复交完，再接到它下面。 */
const hear = async ($: EngineInterface, told: Told, call: string) => {
  // 硬盘可能刚接上，还没轮到读记录：先看清库里用的是哪种语言，才不会写错地方
  await setWritingFor($, await root($))
  const rows = await $.session.messages()
  if (isOffRecord(requestOf(rows))) {
    hasReported = true
    $.ui.toast(tx('按你说的，这轮没记', 'Not saved, as you asked'))
    return { result: `${wx('本人说了这一轮别记，没有记。', 'The user asked not to save this turn, so nothing was saved. ')}${goOn()}` }
  }
  const dropped: string[] = []
  const given = ((Array.isArray(told.lines) ? told.lines : []) as { text?: unknown; link?: unknown; label?: unknown }[])
    .filter(l => typeof l?.text === 'string')
    .map(l => {
      const kept = settled(plain(String(l.text)))
      dropped.push(...kept.dropped)
      return { text: kept.text, link: typeof l.link === 'string' ? l.link : '', label: typeof l.label === 'string' ? l.label.trim() : '' }
    })
    .filter(l => l.text !== '')
    .slice(0, 4)
  const isShown = told.show === true && given.length > 0
  const at = await now($)
  const reason = leaks(String(told.reason ?? '')) ? wx('已省略', 'left out') : String(told.reason ?? '')
  const left = dropped.length === 0 ? '' : wx(`这几句说的是还没定的事，没有记：${dropped.join(' ')} `, `These were not saved because they are not settled yet: ${dropped.join(' ')} `)
  // 这次调用自己的参数不算"对话里说过"
  const said = wholeText(rows.map(r => ({ ...r, toolUses: r.toolUses.filter(u => u.tool !== REPORT) })))
  if (!isShown && !(told.remember === true && given.length > 0)) {
    const talk = cleanTalk(told.talk)
    if (talk !== '') {
      const { matter, item } = await fileUnder($, String(told.matter ?? ''), String(told.item ?? ''))
      if (matter === '') return { deny: wx('talk 要写清是哪件事：填上 matter 再调用一次。只是闲聊、随口一问的，把 talk 去掉再调用一次。', 'talk has to say which topic it is about: fill in matter and call again. If this was only small talk or a passing question, leave talk empty and call again.') }
      const names = namesHeard(told.names, matter, item)
      if (leaks([talk, matter, item, ...names.flatMap(n => [n.name, n.what])].join('\n'), said)) return { deny: hasSecret() }
      const stray = strayNumbers([{ text: talk }], said)
      if (stray.length > 0) return { deny: notHeard(stray) }
      const card = await keepTalk($, at, call, talk, matter, item, names, call)
      hasReported = true
      await trace($, { at, kind: 'judge', by: 'main', remember: false, shown: false, reason, talk: card?.id ?? '', dropped: dropped.length })
      const kept = card === null
        ? wx('这件事今天已经记过定下来的，没有另留一句。', 'Something was already settled on this today, so no extra line was left. ')
        : wx(`已留了一句谈到哪了，编号 ${card.id}。今天这件事要是定下来了，会换成定下来的那条。`, `Left one line on where this got to, as ${card.id}. If it is settled later today, that note replaces it. `)
      return { result: `${kept}${goOn()}` }
    }
    hasReported = true
    await trace($, { at, kind: 'judge', by: 'main', remember: false, shown: false, reason, dropped: dropped.length })
    return { result: `${wx('好，这一轮不记。', 'OK, nothing saved for this turn. ')}${left}${goOn()}` }
  }
  const title = settledTitle(plain(String(told.title ?? ''))) || headOf(given[0]?.text ?? '')
  const { matter, item } = await fileUnder($, String(told.matter ?? ''), String(told.item ?? ''))
  const names = namesHeard(told.names, matter, item)
  const changed = cleanChanged(told.changed, at.split(' ')[0] ?? '')
  if (leaks([title, matter, item, ...names.flatMap(n => [n.name, n.what]), ...changed.map(stepText), ...given.map(l => l.text)].join('\n'), said)) return { deny: hasSecret() }
  const stray = strayNumbers([...given, ...changed.map(x => ({ text: stepText(x) }))], said)
  if (stray.length > 0) return { deny: notHeard(stray) }

  const cwd = await $.session.cwd()
  const lines: CardLine[] = []
  let proofs = 0
  for (const l of given) {
    const link = proofs < 3 && l.link !== '' ? proofOf(l.link, l.label, cwd) : null
    const isUsable = link !== null && !leaks(`${link.target} ${link.label}`) && (!link.target.startsWith('/') || (await $.fs.exists(link.target)))
    if (isUsable) proofs++
    lines.push({ text: l.text, link: isUsable ? link : null })
  }
  const card = await keep($, at, call, '', title, lines, matter, item, names, changed, call)
  hasReported = true
  if (isShown) await update($, cards, list => [...list, { ...card, isWaiting: true }].slice(-30))
  await trace($, { at, kind: 'judge', by: 'main', remember: true, shown: isShown, reason, card: card.id, dropped: dropped.length })
  const saved = wx(
    `已记到本地，编号 ${card.id}${isShown ? '，会显示在你接着写的那段回复下面' : ''}。本人说哪句记得不对时，先在回复里说清楚，再调用 welltold 的 correct 工具改正那一句。`,
    `Saved to the local notes as ${card.id}${isShown ? '; it will show under the reply you are about to write' : ''}. If the user says something in it is wrong, set it straight in your reply first, then fix it with welltold's correct tool. `,
  )
  return { result: `${saved}${left}${goOn()}` }
}

/**
 * 在后台请主会话自己（同一个模型、同样的上下文）写一段汇报，同时记到本地。
 * 回复交完后自动来的（run 为 null）：只在主会话这一轮没有自己汇报时才来，先看有没有阶段性进展，有才写，框挂在那段回复下面。
 * 本人输入 /welltold 来的（run 是那次命令的编号）：不判断，直接写，框画在那条命令下面。
 */
const consider = async ($: EngineInterface, durationMs: number | null, run: string | null = null, endedAt: number | null = null) => {
  await setWritingFor($, await root($))
  const isAsked = run !== null
  const settle = (patch: Partial<Run>) => (run === null ? undefined : update($, runs, list => list.map(r => (r.key === run ? { ...r, ...patch } : r))))
  const rows = await $.session.messages()
  const found = gather(rows, await $.session.cwd())
  if (found === null) {
    await settle({ failed: tx('这个对话里还没有可汇报的内容。', 'Nothing to report in this conversation yet.') })
    return
  }
  const answer = tailOf(found.answer)
  if (isOffRecord(found.request)) {
    await settle({ failed: tx('按你说的，这轮没记。', 'Not saved, as you asked.') })
    return
  }
  // 主会话这一轮已经自己记过：插件中途重新加载、会话重新打开之后，不再补一条重复的
  if (!isAsked && hasTold(rows, REPORT)) return
  const fingerprint = tag(found.request + '\n' + found.answer)
  if (!isAsked) {
    const seen = await read($, judged)
    if (seen.includes(fingerprint) || seen.includes(answer)) return
    if (found.tools < 3 && (durationMs ?? 0) < 45_000 && !DECISION.test(found.request)) return
    await update($, judged, list => [...list, fingerprint].slice(-200))
  }

  const candidates: CardLink[] = []
  for (const c of found.candidates) {
    if (candidates.length < 12 && !leaks(`${c.target} ${c.label}`) && (!c.target.startsWith('/') || (await $.fs.exists(c.target)))) candidates.push(c)
  }
  const last = (await read($, cards)).at(-1)
  const none = wx('没有', 'none')
  const question = [
    wx(RULES, RULES_EN),
    ...(isAsked
      ? [wx(
          '【本人主动要汇报】本人刚输入了 /welltold，要你现在就汇报：从【上一段汇报】之后到现在，做了什么、到哪了；没有上一段，就汇报最近这一轮。这次不用判断，show 填 true，照第二条写。',
          "[The user asked for a report] The user just typed /welltold and wants a report now: what was done since [The last report], and where things stand. If there is no last report, cover the latest turn. Don't judge whether it is worth saving this time; set show to true and write it as rule 2 says.",
        )]
      : []),
    wx('【本人这一次说的话】', '[What the user said this time]'),
    found.request.slice(-4000),
    wx('【我这一轮最后的回复】', '[My final reply this turn]'),
    found.answer.slice(-8000),
    wx('【上一段汇报】', '[The last report]'),
    last === undefined ? none : [last.title, ...last.lines.map(l => l.text)].join('\n'),
    wx('【可以打开的东西】', '[Things that can be opened]'),
    candidates.length === 0 ? none : candidates.map((c, i) => `${i + 1}. ${c.label}${wx('：', ': ')}${c.target}`).join('\n'),
    wx('【现有的事项】', '[Existing topics]'),
    matterList(mattersHere(everything(), (await read($, log)).catalog, await folderOf($))),
    nameList(namesHere(await folderOf($))),
  ].join('\n')
  const said = `${wholeText(rows)}\n${question}`

  const startedAt = await $.clock.now()
  const ask = async (extra: string) => {
    const r = await $.model.fork({ prompt: question + extra })
    const verdict = r.isAnswered ? parseVerdict(r.text) : null
    if (verdict !== null) {
      verdict.title = settledTitle(plain(verdict.title))
      verdict.lines = verdict.lines.map(l => ({ ...l, text: settled(plain(l.text)).text })).filter(l => l.text !== '')
      if (verdict.title === '') verdict.title = headOf(verdict.lines[0]?.text ?? '')
    }
    return { verdict, usage: 'usage' in r ? r.usage : null, effort: 'effort' in r ? r.effort : undefined, failed: r.isAnswered ? '' : r.reason }
  }
  let reply = await ask('')
  let stray = reply.verdict !== null ? strayNumbers(reply.verdict.lines, said) : []
  if (stray.length > 0) {
    reply = await ask(wx(`\n【上次写的不能用】这些数字在对话里找不到：${stray.join('、')}。改成对话里的写法，或者去掉，重新输出整段 JSON。`, `\n[The last version cannot be used] These numbers are not in the conversation: ${stray.join(', ')}. Write them the way they appear there, or leave them out, and output the whole JSON again.`))
    stray = reply.verdict !== null ? strayNumbers(reply.verdict.lines, said) : []
  }
  const at = await now($)
  const v = reply.verdict
  const remember = v !== null && (v.remember || isAsked) && v.lines.length > 0 && stray.length === 0 && !leaks([v.title, v.matter, v.item, ...v.lines.map(l => l.text)].join('\n'), said)
  const isShown = remember && (v.show || isAsked)
  const line = { at, kind: 'judge', by: 'fork', asked: isAsked, remember, shown: isShown, reason: leaks(v?.reason ?? reply.failed) ? wx('已省略', 'left out') : v?.reason ?? reply.failed, stray, tools: found.tools, durationMs, ms: (await $.clock.now()) - startedAt, effort: reply.effort, usage: reply.usage }
  if (!remember || v === null) {
    // 什么都没定，可是谈的是正事：留一句谈到哪了
    const talk = isAsked ? '' : cleanTalk(v?.talk)
    const on = talk === '' ? { matter: '', item: '' } : await fileUnder($, v?.matter ?? '', v?.item ?? '')
    if (on.matter !== '' && !leaks(`${talk}\n${on.matter}\n${on.item}`, said) && strayNumbers([{ text: talk }], said).length === 0) {
      const names = namesHeard(v?.names, on.matter, on.item).filter(n => !leaks(`${n.name} ${n.what}`, said))
      await keepTalk($, at, fingerprint, talk, on.matter, on.item, names)
    }
    await trace($, { ...line, endedAt })
    await settle({ failed: v === null ? tx(`汇报没写成：回答读不出来（${reply.failed || '格式不对'}）。`, "The report couldn't be written: the answer was unreadable.") : stray.length === 0 ? tx('这一段没有新决定，没记。', 'No new decisions here, so nothing was saved.') : tx(`汇报没写成：有数字在对话里找不到（${stray.join('、')}）。`, `The report couldn't be written: some numbers aren't in the conversation (${stray.join(', ')}).`) })
    return
  }

  const lines: CardLine[] = v.lines.map(l => ({ text: l.text, link: candidates[l.n - 1] ?? null }))
  const filed = await fileUnder($, v.matter, v.item)
  const names = namesHeard(v.names, filed.matter, filed.item).filter(n => !leaks(`${n.name} ${n.what}`, said))
  const changed = cleanChanged(v.changed, at.split(' ')[0] ?? '').filter(x => !leaks(stepText(x), said) && strayNumbers([{ text: stepText(x) }], said).length === 0)
  const card = await keep($, at, run ?? fingerprint, isAsked ? '' : answer, v.title, lines, filed.matter, filed.item, names, changed)
  if (!isShown) {
    await trace($, { ...line, card: card.id, endedAt })
    return
  }
  const drawnAt = await $.clock.now()
  unpainted.set(card.id, { ...line, card: card.id, endedAt, drawnAt })
  await update($, cards, list => [...list, card].slice(-30))
  await settle({ card: card.id })
  const where = isAsked ? wx('显示在本人刚输入的 /welltold 下面', 'under the /welltold the user just typed') : wx('显示在你上一条回复下面', 'under your last reply')
  await tellAgent($, card, wx(`你刚才在后台按 welltold 的规矩写了一段汇报，${where}（本人看到的就是这些）：`, `You just wrote a report in the background, following welltold's rules. It is shown ${where}, and this is exactly what the user sees:`))
}

/** 写好还没画出来的卡片；第一次画的时候记下时刻和本人那时的状态。 */
const unpainted = new Map<string, object>()
const painted = ($: EngineInterface, id: string) => {
  const line = unpainted.get(id)
  if (line === undefined) return
  unpainted.delete(id)
  void (async () => trace($, { ...line, paintedAt: await $.clock.now() }))().catch(() => {})
}

const later = ($: EngineInterface, durationMs: number | null, run: string | null = null, endedAt: number | null = null) => {
  $.clock.after(300, () =>
    consider($, durationMs, run, endedAt).catch(async (err: unknown) => {
      const why = `${tx('汇报没写成：', "The report couldn't be written: ")}${String(err).slice(0, 120)}`
      if (run === null) $.ui.toast(`welltold ${why}`)
      else await update($, runs, list => list.map(r => (r.key === run ? { ...r, failed: why } : r)))
    }),
  )
}

const follow = async ($: EngineInterface, link: CardLink) => {
  if (link.kind === 'open') {
    const ran = await $.process.run(['/usr/bin/open', link.target])
    if (ran.exitCode !== 0) $.ui.toast(tx(`打不开：${link.label}`, `Couldn't open ${link.label}`))
    return
  }
  if (!(await $.fs.exists(link.target))) {
    $.ui.toast(tx(`找不到：${link.label}`, `Couldn't find ${link.label}`))
    return
  }
  // 文件开头的属性、指向别的文件的相对路径，在这里都点不动：只留字
  const text = (await $.fs.read(link.target)).slice(0, 90_000).replace(/^---\n[\s\S]*?\n---\n/, '').replace(/(?<!!)\[([^\]]*)\]\(<(?![a-z]+:)[^>]*>\)/g, '$1')
  await update($, doc, () => ({ title: link.label, text }))
  await $.ui.open({ id: DOC, title: link.label })
}

export async function todayOf($: EngineInterface) {
  return (await now($)).split(' ')[0] ?? ''
}

/** 读过的进展文件：没变过的不重读。 */
const seen = new Map<string, { stamp: string; entries: Entry[] }>()
/** 读过的日记文件，也是没变过的不重读。 */
const seenBriefs = new Map<string, { stamp: string; brief: Brief }>()
const seenPages = new Map<string, { stamp: string; page: Page | null }>()
const seenWeeks = new Map<string, { stamp: string; parts: WeekPart[] | null }>()

/** 花费的账放在哪：一个月一个文件；before.jsonl 是装上每天的用量以前的，照对话记录补算，一天一行。 */
const costFolder = async ($: EngineInterface) => `${await root($)}/.welltold/cost`
const costFiles = async ($: EngineInterface, folder: string) =>
  (await $.fs.list(folder).catch(() => [])).filter(f => f.kind === 'file' && /^(\d{4}-\d{2}|before)\.jsonl$/.test(f.name)).sort((a, b) => (a.name < b.name ? -1 : 1))
const seenCosts = new Map<string, { stamp: string; rows: CostRow[]; uses: Record<string, Use> }>()
/** 读账。文件没变不重读。 */
const loadCosts = async ($: EngineInterface) => {
  const folder = await costFolder($)
  const rows: CostRow[] = []
  const daily: Record<string, Use>[] = []
  for (const f of await costFiles($, folder)) {
    const path = `${folder}/${f.name}`
    const stamp = `${f.mtimeMs}:${f.size}`
    let had = seenCosts.get(path)
    if (had?.stamp !== stamp) {
      try {
        const file = await $.fs.read(path)
        had = { stamp, rows: parseCosts(file), uses: parseUses(file) }
        seenCosts.set(path, had)
      } catch {
        // 正好有别的会话在写：先用上次读到的
      }
    }
    for (const row of had?.rows ?? []) rows.push(row)
    if (had !== undefined) daily.push(had.uses)
  }
  ledger = rows
  uses = Object.fromEntries([...new Set(daily.flatMap(Object.keys))].sort().flatMap(day => {
    const use = sumUse(daily.map(x => x[day]))
    return use === null ? [] : [[day, use]]
  }))
}

/** 这个会话到现在一共折合多少美元，Claude Code 自己算的，子任务也在内；这里拿不到就是 null。 */
const totalSpent = async ($: EngineInterface) => (await $.session.usage().catch(() => null))?.cost?.usd ?? null

/** 会话一开，找到上次记到哪：账上有这个会话就接着算，没有就从现在算起。总数比账上的小，是会话重开过、从头计了。 */
const startCharging = async ($: EngineInterface) => {
  const total = await totalSpent($)
  const session = await $.session.id()
  const last = ledger.findLast(x => x.session === session && x.total !== null)?.total ?? null
  spent = total !== null && last !== null && total >= last ? last : total
}

/** 记账一笔一笔来，先后不能乱：没记速记的那几轮，是照先后算到下一条头上的。 */
let charging: Promise<unknown> = Promise.resolve()
/** 把上次记账以后花的记成一行；id 是这一轮记下的那条速记，没有就空着。没记成不耽误别的事，漏掉的钱下一行会补上。 */
const charge = ($: EngineInterface, id: string) => {
  const [mine, count] = [spans, tokens]
  spans = []
  tokens = 0
  charging = charging
    .then(async () => {
      if (!(await isReachable($, await root($)))) return
      const total = await totalSpent($)
      const from = spent ?? total ?? 0
      const usd = total === null ? 0 : total >= from ? total - from : total
      const ms = spanOf(mine, clockedTo)
      if (id === '' && usd === 0 && ms === 0 && count === 0) return
      const row: CostRow = { session: await $.session.id(), id, usd, ms, tokens: count, total, isRough: false }
      const [today = '', time = ''] = (await now($)).split(' ')
      const [hour = 0, minute = 0] = time.split(':').map(Number)
      const midnight = (await $.clock.now()) - (hour * 60 + minute) * 60_000
      const on = msByDay(mine, clockedTo, midnight, today)
      await rewrite($, `${await costFolder($)}/${today.slice(0, 7)}.jsonl`, before => before + costLine(row, Object.keys(on).length === 0 ? { [today]: 0 } : on))
      spent = total
      clockedTo = Math.max(clockedTo, ...mine.map(x => x[1]))
      await load($)
    })
    .catch(() => {})
  return charging
}

/** 事项模板：本人和 AI 共用的一份事项清单，记进展、写日记都按它来分。 */
const templateOf = async ($: EngineInterface) => `${await root($)}/${inLibrary('template')}`

/** folder 下面按年分的文件夹里，名字是日期的那些文件，从早到晚。 */
const daysIn = async ($: EngineInterface, folder: string) => {
  const files: { day: string; path: string; stamp: string }[] = []
  try {
    for (const year of await $.fs.list(folder)) {
      if (year.kind !== 'dir' || !/^\d{4}$/.test(year.name)) continue
      for (const f of await $.fs.list(`${folder}/${year.name}`)) {
        const day = /^(\d{4}-\d{2}-\d{2})\.md$/.exec(f.name)?.[1]
        if (day !== undefined) files.push({ day, path: `${folder}/${year.name}/${f.name}`, stamp: `${f.mtimeMs}:${f.size}` })
      }
    }
  } catch {
    // 还没记过，文件夹不存在
  }
  return files.sort((a, b) => (a.day < b.day ? -1 : 1))
}

/** 让浏览器打开一个网址。三种系统各有各的命令，挨个试。 */
export async function openLink($: EngineInterface, url: string, missed = tx('浏览器没打开。', "Couldn't open your browser.")) {
  for (const argv of [['/usr/bin/open', url], ['xdg-open', url], ['rundll32', 'url.dll,FileProtocolHandler', url]]) {
    if ((await $.process.run(argv).then(r => r.exitCode, () => 1)) === 0) return
  }
  $.ui.toast(missed)
}

/** 把本地记录读进侧边栏。别的会话记的也在同一批文件里，所以隔一阵就重看一遍；文件没变不重读，内容没变不重画。 */
export async function load($: EngineInterface) {
  const base = await root($)
  await setWritingFor($, base)
  const cwd = await $.session.cwd()
  const entries: Entry[] = []
  for (const f of await daysIn($, `${base}/${inLibrary('notes')}`)) {
    let had = seen.get(f.path)
    if (had?.stamp !== f.stamp) {
      try {
        had = { stamp: f.stamp, entries: parseDay(await $.fs.read(f.path), cwd, f.day) }
        seen.set(f.path, had)
      } catch {
        // 正好有别的会话在写这个文件：先用上次读到的，下次再读
      }
    }
    entries.push(...(had?.entries ?? []))
  }
  whole = entries.filter(x => x.isTalk !== true)
  talks = entries.filter(x => x.isTalk === true)
  let order: Order = { matters: [] }
  try {
    const kept = `${base}/.welltold/order.json`
    if (await $.fs.exists(kept)) order = parseOrder(await $.fs.read(kept))
  } catch {
    // 手动排的先后读不出来，就按名称排
  }
  const briefs: Brief[] = []
  for (const f of (await daysIn($, `${base}/${inLibrary('journal')}`)).slice(-400)) {
    let had = seenBriefs.get(f.path)
    if (had?.stamp !== f.stamp) {
      try {
        had = { stamp: f.stamp, brief: parseBrief(await $.fs.read(f.path), f.day) }
        seenBriefs.set(f.path, had)
      } catch {
        // 正在被改写：先用上次读到的
      }
    }
    if (had !== undefined) briefs.push(had.brief)
  }
  let catalog: Matter[] = []
  try {
    const kept = await templateOf($)
    if (await $.fs.exists(kept)) catalog = parseTemplate(await $.fs.read(kept))
  } catch {
    // 模板读不出来就当还没有
  }
  const pages: Page[] = []
  try {
    const folder = `${base}/${inLibrary('topics')}`
    for (const f of await $.fs.list(folder)) {
      if (f.kind !== 'file' || !f.name.endsWith('.md')) continue
      const path = `${folder}/${f.name}`
      const stamp = `${f.mtimeMs}:${f.size}`
      let had = seenPages.get(path)
      if (had?.stamp !== stamp) {
        try {
          had = { stamp, page: parsePage(await $.fs.read(path), path) }
          seenPages.set(path, had)
        } catch {
          // 正在被改写：先用上次读到的
        }
      }
      if (had?.page != null) pages.push(had.page)
    }
  } catch {
    // 还没有索引
  }
  const weeks: Week[] = []
  for (const f of await weeksIn($)) {
    const id = /(\d{4}-W\d{2})(?:-变化|-changes)?\.md$/.exec(f.path)?.[1]
    if (id === undefined) continue
    let had = seenWeeks.get(f.path)
    if (had?.stamp !== f.stamp) {
      try {
        had = { stamp: f.stamp, parts: parseWeek(await $.fs.read(f.path)) }
        seenWeeks.set(f.path, had)
      } catch {
        // 正在被改写：先用上次读到的
      }
    }
    if (had === undefined) continue
    let week = weeks.find(w => w.id === id)
    if (week === undefined) weeks.push((week = { id, parts: [], file: '', own: '' }))
    if (had.parts === null) week.own = f.path
    else Object.assign(week, { parts: had.parts, file: f.path })
  }
  await loadCosts($).catch(() => {})
  const { at: pastAt } = await pastFile($)
  const more = await loadMore($)
  const today = await todayOf($)
  const fresh: Log = { today, session: await $.session.id(), base, isThere: await isReachable($, base), entries: whole.slice(-LOG_MOST), talks: talks.slice(-LOG_MOST), order, briefs, catalog, pages, weeks, costs: costsOf(ledger), uses, past: pastAt, more }
  if (JSON.stringify(await read($, log)) !== JSON.stringify(fresh)) await update($, log, () => fresh)
}

/** 在日志里记一行：索引更新了什么，或者哪一份没写成、为什么。 */
export async function note($: EngineInterface, did: string, what: string, detail: string) {
  const line = logLine(await now($), did, what, detail)
  await rewrite($, `${await root($)}/${inLibrary('log')}`, old => `${old === '' ? `${logHead()}\n` : old}${line}`)
}

/**
 * 把一天的记录再聚合一层，写成日记，存到记录文件夹的"日记"下面。
 * 只把这一天的记录交给模型，不带会话上下文；还没定的话、对不上的数字，存之前去掉。没写成的在日志里留一行，返回原因，过一阵再试。
 */
const writeBrief = async ($: EngineInterface, day: string): Promise<string> => {
  await update($, drafting, d => ({ busy: [...d.busy.filter(x => x !== day), day], failed: d.failed.filter(f => f.day !== day) }))
  let why = ''
  try {
    await load($)
    const entries = whole.filter(x => x.day === day)
    const path = `${await root($)}/${inLibrary('journal')}/${day.slice(0, 4)}/${day}.md`
    if (entries.length === 0) why = wx('当天没有记录。', 'no notes that day')
    else if (!(await isTaken($, path))) {
      const said = await penBrief($, prefs.model, day, entries)
      why = said.why
      if (why === '') {
        // 前几天有记录而日记还没写的，会一起补上，也算
        const days = [...(await read($, log)).briefs.map(b => b.day), ...whole.map(x => x.day).filter(d => d >= shiftDay(day, -BRIEF_BACK))]
        const before = days.filter(d => d < day).sort().at(-1) ?? ''
        const file = briefFile(day, said.text, entries, before, await now($), briefCover(entries))
        await replace($, path, file)
      }
    }
  } catch (err) {
    why = String(err).slice(0, 120)
  }
  if (why !== '') await note($, wx('日记没写成', 'Journal not written'), day, why).catch(() => {})
  await update($, drafting, d => ({ busy: d.busy.filter(x => x !== day), failed: why === '' ? d.failed : [...d.failed.filter(f => f.day !== day), { day, why }].slice(-20) }))
  await load($).catch(() => {})
  return why
}

/** 从今天往回数的那几天，最近的在前。 */
const weekBack = (today: string) => (today === '' ? [] : Array.from({ length: BRIEF_BACK }, (_, i) => shiftDay(today, -i)))

const indexPath = async ($: EngineInterface) => `${await root($)}/${inLibrary('contents')}`

/** “周记”文件夹里的每一篇，插件写的和本人自己写的都在内。 */
const weeksIn = async ($: EngineInterface) => {
  const out: { path: string; stamp: string }[] = []
  const folder = `${await root($)}/${inLibrary('weekly')}`
  for (const year of await $.fs.list(folder).catch(() => [])) {
    if (year.kind !== 'dir' || !/^\d{4}$/.test(year.name)) continue
    for (const f of await $.fs.list(`${folder}/${year.name}`).catch(() => [])) if (f.kind === 'file' && f.name.endsWith('.md')) out.push({ path: `${folder}/${year.name}/${f.name}`, stamp: `${f.mtimeMs}:${f.size}` })
  }
  return out
}

/** 照现有的进展和事项页，把总目录、名字索引，和每张事项页里由程序列的那几部分重列一遍。不请模型；内容没变的不写。 */
export async function writeIndex($: EngineInterface) {
  const { pages, briefs, order, more, isThere } = await read($, log)
  // 记录文件夹不在（盘没接上、被移走了），不照着原路径另建一个空的
  if (!isThere) return
  const base = await root($)
  const halt = haltNow(more)
  const inMatter = (name: string) => whole.filter(x => x.matter === name)
  await relistPages($, base)
  // 停更以后，没有事项页的那几件也放一张，只列速记，不请模型：点进来有东西看，新会话里的 AI 也读得到
  for (const { name } of halt === null ? [] : recentMatters(whole.filter(x => x.matter !== ''))) {
    if (isPaging(name) || pages.some(p => p.name === name) || !isStale(halt, undefined, inMatter(name))) continue
    const path = `${base}/${inLibrary('topics')}/${pageName(name)}`
    const file = listFile(name, inMatter(name), whole, base)
    const had = (await $.fs.exists(path)) ? await $.fs.read(path) : ''
    if (had !== file && isListHere(had)) await rewrite($, path, before => (isListHere(before) ? file : before)).catch(() => {})
  }
  await refresh($, `${base}/${inLibrary('names')}`, namesFile(everything()))
  await refresh($, await indexPath($), indexFile(pages, whole, briefs.map(b => b.day), order, (await weeksIn($)).map(w => w.path.slice(`${base}/${inLibrary('weekly')}/`.length)), halt, talks, isFullEdition))
}

/** 请人写一件事这一周的变化，配上依据了几条和指纹。 */
const tellWeek = async ($: EngineInterface, row: ReturnType<typeof weekRows>[number]): Promise<{ part: WeekPart | null; why: string }> => {
  const { told, why } = await penWeek($, prefs.model, { name: row.name, before: row.before, entries: row.entries })
  return { part: told === null ? null : { name: row.name, before: row.before, ...told, count: row.entries.length, covers: row.covers }, why }
}

/** 这一周里该写的那几节，和有没有哪一节的事已经不在这一周了。 */
const weekBehind = (weeks: readonly Week[], day: string, at: string) => {
  const had = weeks.find(w => w.id === weekId(day))
  const rows = weekRows(whole, weeks, day)
  const behind = rows.filter(r => isDue(r.entries, had?.parts.find(p => p.name === r.name), x => weekCover(x, r.before), at))
  return { had, rows, behind, isGone: (had?.parts ?? []).some(p => !rows.some(r => r.name === p.name)) }
}

/**
 * 更新 day 所在那一周的周记：哪几件事有新记的，就只重写那几节，别的原样留着。
 * 那个名字已经被本人自己写的周记占了，就在旁边另存一份，不动本人那篇。没写成的在日志里留一行，返回原因，过一阵再试。
 */
const writeWeek = async ($: EngineInterface, day: string): Promise<string> => {
  const id = weekId(day)
  const whys: string[] = []
  try {
    await load($)
    const { weeks } = await read($, log)
    const { had, rows, behind, isGone } = weekBehind(weeks, day, await now($))
    if (behind.length > 0 || isGone) {
      await update($, drafting, d => ({ busy: [...d.busy.filter(x => x !== id), id], failed: d.failed.filter(f => f.day !== id) }))
      const told = await Promise.all(behind.map(r => tellWeek($, r).catch((err: unknown) => ({ part: null, why: String(err).slice(0, 120) }))))
      told.forEach((t, i) => t.part === null && whys.push(`${behind[i]?.name}${wx('：', ': ')}${t.why}`))
      const made = told.flatMap(t => t.part ?? [])
      if (made.length > 0 || isGone) {
        const folder = `${await root($)}/${inLibrary('weekly')}`
        const year = id.slice(0, 4)
        const main = `${folder}/${year}/${id}.md`
        const path = (await isTaken($, main)) ? `${folder}/${year}/${id}${inLibrary('beside')}.md` : main
        const at = await now($)
        const last = weeks.filter(w => w.id < id && w.file !== '').sort((a, b) => (a.id < b.id ? 1 : -1))[0]?.file ?? ''
        await rewrite($, path, before => {
          if (isOthers(before)) throw new Error(`${notOurs()}${wx('：', ': ')}${path}`)
          // 写的这会儿，别的会话可能已经更新了别的几节：以文件里现在的为底，只换自己写的
          const kept = parseWeek(before) ?? []
          const parts = rows.flatMap(r => made.find(p => p.name === r.name) ?? kept.find(p => p.name === r.name) ?? [])
          return weekFile(day, parts, whole.filter(x => weekOf(day).includes(x.day)), last === '' ? '' : last.slice(folder.length + 1), at)
        })
        // 新的一篇要列进总目录
        if (had === undefined || had.file === '') await writeIndex($).catch(() => {})
      }
    }
  } catch (err) {
    whys.push(String(err).slice(0, 120))
  }
  const why = whys.join(wx('；', '; '))
  if (why !== '') await note($, wx('周记没写成', 'Weekly review not written'), id, why).catch(() => {})
  await update($, drafting, d => ({ busy: d.busy.filter(x => x !== id), failed: why === '' ? d.failed.filter(f => f.day !== id) : [...d.failed.filter(f => f.day !== id), { day: id, why }].slice(-20) }))
  await load($).catch(() => {})
  return why
}

/** 几个会话同时开着，都想写同一份东西：先到的占住，写完放开。占着的会话要是中途关了，过十分钟算没人占。记号读写失败，就当没人占。 */
const HELD_MS = 600_000
export async function claim($: EngineInterface, what: string) {
  const at = await $.clock.now()
  try {
    const { value, version } = await $.store.get(`claim:${what}`, { isVersioned: true })
    const held = Number(value) || 0
    if (held > 0 && at >= held && at - held < HELD_MS) return false
    return (await $.store.set(`claim:${what}`, at, { ifVersion: version })).isSet
  } catch {
    return true
  }
}

/** 有没有会话正在补记以前的对话。 */
const PASTING = 'past'
const isPasting = async ($: EngineInterface) => {
  const [at, now] = [Number(await $.store.get(`claim:${PASTING}`).catch(() => 0)) || 0, await $.clock.now()]
  return at > 0 && now >= at && now - at < HELD_MS
}

/** 没写成的隔多久再试：10 分钟、30 分钟，以后每两小时一次。记在各会话共用的地方，免得几个会话轮着去试。 */
const RETRY_MS = [600_000, 1_800_000, 7_200_000]
type Retry = { times: number; at: number }
const retryOf = async ($: EngineInterface, what: string) => ((await $.store.get(`retry:${what}`).catch(() => undefined)) ?? { times: 0, at: 0 }) as Retry

/** 写一份：占得到才写；占到以后再看一眼，别的会话可能刚写好。isEager 是会话刚开，不管上次什么时候没写成，先试一次。返回有没有真的去写。 */
const writeOne = async ($: EngineInterface, what: string, isEager: boolean, isBehind: () => Promise<boolean>, write: () => Promise<string>): Promise<boolean> => {
  const { times, at } = await retryOf($, what)
  const wait = RETRY_MS[Math.min(times, RETRY_MS.length) - 1] ?? 0
  const since = (await $.clock.now()) - at
  if (!isEager && since >= 0 && since < wait) return false
  if (!(await claim($, what))) return false
  try {
    await load($)
    if (!(await isBehind())) return false
    const why = await write()
    if (why !== '') await $.store.set(`retry:${what}`, { times: times + 1, at: await $.clock.now() }).catch(() => {})
    else if (times > 0) await $.store.set(`retry:${what}`, { times: 0, at: 0 }).catch(() => {})
    return true
  } finally {
    await $.store.set(`claim:${what}`, 0).catch(() => {})
  }
}

/** 现在该写的：哪几天的日记、哪几周的周记、哪几件事的事项页。more 是刚动过的那几天，再早也看。 */
const behindNow = async ($: EngineInterface, more: readonly string[]) => {
  const at = await now($)
  const { briefs, pages, weeks, today, more: extra } = await read($, log)
  const days = [...new Set([...weekBack(today), ...more])].filter(day => {
    const had = briefs.find(b => b.day === day)
    return had?.isOwn !== true && isDue(whole.filter(x => x.day === day), had, briefCover, at)
  })
  // 从早到晚：后一周要用前一周走到哪
  const back = today === '' ? [] : Array.from({ length: WEEK_BACK }, (_, i) => shiftDay(today, -7 * i))
  const inWeeks = [...new Map([...back, ...more].map(day => [weekId(day), day])).values()].sort().filter(day => {
    const { behind, isGone } = weekBehind(weeks, day, at)
    return behind.length > 0 || isGone
  })
  // 到期了就不再写事项页
  const matters = haltNow(extra) === '' ? [] : recentMatters(whole.filter(x => x.matter !== '')).map(m => m.name).filter(name => isDue(whole.filter(x => x.matter === name), pages.find(p => p.name === name), storyCover, at))
  return { days, weeks: inWeeks, matters }
}

/** 正在看着写的时候又有人叫，写完再看一遍：queued 是下一遍，isEager 照叫的那次。touched 是动过的那几天。 */
let isTending = false
let queued: { isEager: boolean } | null = null
const touched = new Set<string>()
/**
 * 看一遍有什么该写的，写掉：会话一开、记完一条、每隔几分钟都来一次。没到该写的时候不请模型。
 * 日记、周记、事项页各排各的队，一份一份写；一次最多补三天日记、六张事项页，剩下的下一次接着补。
 */
export async function tend($: EngineInterface, isEager = false): Promise<void> {
  if (isTending) {
    queued = { isEager: isEager || queued?.isEager === true }
    return
  }
  isTending = true
  try {
    await load($)
    // 正在补记以前的对话：等补完了一起写，免得同一天的日记写好几遍
    if (await isPasting($)) return
    const more = [...touched]
    touched.clear()
    const due = await behindNow($, more)
    // 别的会话已经替这边写好的，不再说没写成
    const late = new Set<string>([...MORE_DRAFTS, ...due.days, ...due.weeks.map(weekId)])
    if ((await read($, drafting)).failed.some(f => !late.has(f.day))) await update($, drafting, d => ({ ...d, failed: d.failed.filter(f => late.has(f.day)) }))
    const isLate = async (kind: 'days' | 'weeks' | 'matters', name: string) => (await behindNow($, more))[kind].includes(name)
    // 只数真去写了的：前面几份一直写不成、还没到再试的时候，不挡着后面的
    const inLine = async (names: readonly string[], most: number, one: (name: string) => Promise<boolean>) => {
      let count = 0
      for (const name of names) if (count < most && (await one(name).catch(() => true))) count++
    }
    await Promise.all([
      inLine(due.days, 3, day => writeOne($, `brief:${day}`, isEager, () => isLate('days', day), () => writeBrief($, day))),
      inLine(due.weeks, WEEK_BACK, day => writeOne($, `week:${weekId(day)}`, isEager, () => isLate('weeks', day), () => writeWeek($, day))),
      inLine(due.matters, 6, name => writeOne($, `page:${name}`, isEager, () => isLate('matters', name), () => writePage($, name))),
    ])
    // 改的是很早以前的一天，这次又没写成：记着，下次接着看
    if (more.length > 0) {
      const left = await behindNow($, more)
      for (const day of more) if (left.days.includes(day) || left.weeks.some(d => weekId(d) === weekId(day))) touched.add(day)
    }
  } finally {
    isTending = false
  }
  if (queued !== null) {
    const again = queued
    queued = null
    await tend($, again.isEager)
  }
}

/** 记录刚变过：稍等一下，先更新索引（不请模型），再看看有没有该写的。 */
const tendSoon = ($: EngineInterface, day: string) => {
  touched.add(day)
  $.clock.after(1500, () => void load($).then(() => writeIndex($)).catch(() => {}).then(() => tend($)).catch(() => {}))
}

/** AI 填的大事项和子项，对上模板里和记录里已有的写法。 */
const fileUnder = async ($: EngineInterface, rawMatter: string, rawItem: string) => {
  const { catalog } = await read($, log)
  const entries = everything()
  const [m, i] = splitFiled(rawMatter, rawItem)
  const matter = matchName(m, [...entries.map(x => x.matter), ...catalog.map(x => x.name)])
  if (matter === '') return { matter, item: '' }
  const item = matchName(i, [...entries.filter(x => x.matter === matter).map(x => x.item), ...(catalog.find(x => sameName(x.name, matter))?.items ?? [])])
  return { matter, item: sameName(item, matter) ? '' : item }
}

/** 新提炼出的大事项或子项，在事项模板里留一条；模板里已经有的不动。 */
const leaveEntry = async ($: EngineInterface, matter: string, item: string, day: string, title: string) => {
  if (matter === '') return
  const had = (await read($, log)).catalog.find(x => sameName(x.name, matter))
  if (had !== undefined && (item === '' || had.items.some(x => sameName(x, item)))) return
  await rewrite($, await templateOf($), before => addToTemplate(before, matter, item, day, title))
}

/* ---------- 补记最近几天的对话 ---------- */

const PAST_FILE = '.welltold/past.json'
const pastFile = async ($: EngineInterface): Promise<PastFile> => readPastFile(await $.fs.read(`${await root($)}/${PAST_FILE}`).catch(() => ''))
const keepPastFile = async ($: EngineInterface, change: (f: PastFile) => PastFile) =>
  rewrite($, `${await root($)}/${PAST_FILE}`, before => pastFileText(change(readPastFile(before))))
/** 数好的那几批，等本人点头。只留在这个会话的内存里，不写进文件。 */
let found: Pack[] | null = null

/** 本人点了“看看有多少”：读最近几天的对话，数出还没记过的有几轮。只在这台电脑上数，不请模型。 */
const lookBack = async ($: EngineInterface) => {
  const { step } = await read($, past)
  if (step === 'looking' || step === 'busy') return
  await update($, past, () => ({ ...NO_PAST, step: 'looking' as const }))
  try {
    if (!(await isReachable($, await root($)))) throw new Error(gone(await root($)))
    await load($)
    const clock = clockOf(await now($), await $.clock.now())
    const { turns, used } = await readChats($, await claudeHome($), sinceOf(clock), REPORT)
    const { seen: judgedBefore } = await pastFile($)
    const left = missing(turns, everything().map(x => ({ session: x.session, at: clock.msOf(x.day, x.time) })), judgedBefore, await $.clock.now())
    found = packsOf(left, clock)
    if (found.length === 0) await keepPastFile($, f => ({ ...f, at: clock.today }))
    const share = shareOf(found, clock, prefs.model, used)
    const packs = found.length
    await update($, past, () => ({ ...NO_PAST, step: packs === 0 ? ('done' as const) : ('ready' as const), chats: new Set(left.map(t => t.session)).size, turns: left.length, share, of: packs }))
    await load($)
  } catch (err) {
    await update($, past, () => ({ ...NO_PAST, step: 'failed' as const, said: String(err).replace(/^Error: /, '').slice(0, 120) }))
  }
}

/** 把补出来的一条存进当天的速记：日期、时间、会话、文件夹都照当时的，末尾注明是哪天补的。已经有这一条就不动，返回有没有真的存。 */
const keepPast = async ($: EngineInterface, note: PastNote, key: string, title: string, lines: CardLine[], matter: string, item: string, names: Name[], changed: Step[], clock: ReturnType<typeof clockOf>) => {
  const { day, time } = clock.read(note.turn.to)
  const id = `${day.replaceAll('-', '')}${time.replace(':', '')}-${tag(`${note.turn.session}:${key}`)}`
  const record = recordOf({ id, title, time, lines, folder: note.turn.folder, late: clock.today, ...(matter === '' ? {} : { matter }), ...(matter === '' || item === '' ? {} : { item }), names, changed }, note.turn.session)
  let isNew = true
  await rewrite($, `${await root($)}/${inLibrary('notes')}/${day.slice(0, 4)}/${day}.md`, before => {
    isNew = !before.includes(`<!-- welltold ${id} `)
    // 按时间插到当天该在的地方，不是接在最后
    return isNew ? mergeDays(before, `${dayHead(day)}\n\n${record}\n`) : before
  })
  if (!isNew) return false
  await leaveEntry($, matter, item, day, title).catch(() => {})
  touched.add(day)
  return true
}

/** 补一批：请模型挑出定下来的，照平时那几道核对过一遍，再存。返回补了几条；没补成的，why 说为什么。 */
const tellPast = async ($: EngineInterface, pack: Pack, clock: ReturnType<typeof clockOf>): Promise<{ made: number; why: string }> => {
  const { catalog } = await read($, log)
  const question = [
    wx(PAST_RULES, PAST_RULES_EN),
    wx('【现有的事项】', '[Existing topics]'),
    matterList(mattersHere(everything(), catalog, pack.folder)),
    nameList(namesHere(pack.folder)),
    pack.text,
  ].join('\n')
  const { text, why } = await compose($, prefs.model, question, 16_000, 240_000, true)
  if (why !== '') return { made: 0, why }
  const notes = parsePast(text, pack)
  if (notes === null) return { made: 0, why: wx('回答读不出来', 'the answer could not be read') }
  const said = [question, ...pack.turns.flatMap(t => [...t.asks, ...t.replies])].join('\n')
  let made = 0
  const keys = new Set<string>()
  for (const note of notes) {
    // 数字对不上的那句不要；还没定的那句也不要
    const heard = (raw: string) => {
      const kept = settled(plain(raw)).text
      return withoutNumbers(kept, strayNumbers([{ text: kept }], said))
    }
    const given = note.lines.map(l => ({ ...l, text: heard(l.text) })).filter(l => l.text !== '')
    if (given.length === 0) continue
    const named = settledTitle(plain(note.title))
    const title = named === '' || strayNumbers([{ text: named }], said).length > 0 ? headOf(given[0]?.text ?? '') : named
    const { matter, item } = await fileUnder($, note.matter, note.item)
    const { day } = clock.read(note.turn.to)
    const names = namesHeard(note.names, matter, item).filter(n => !leaks(`${n.name} ${n.what}`, said))
    const changed = cleanChanged(note.changed, day).filter(x => !leaks(stepText(x), said) && strayNumbers([{ text: stepText(x) }], said).length === 0)
    if (leaks([title, matter, item, ...given.map(l => l.text)].join('\n'), said)) continue
    const replied = note.turn.replies.join('\n')
    const lines: CardLine[] = []
    for (const l of given) {
      // 链接只认那一轮回复里真有的，文件还得在
      const link = l.link === '' ? null : proofOf(l.link, l.label, note.turn.folder)
      const isUsable = link !== null && replied.includes(l.link) && !leaks(`${link.target} ${link.label}`) && (!link.target.startsWith('/') || (await $.fs.exists(link.target)))
      lines.push({ text: l.text, link: isUsable ? link : null })
    }
    const key = keys.has(note.turn.key) ? `${note.turn.key}-${keys.size}` : note.turn.key
    keys.add(key)
    if (await keepPast($, note, key, title, lines, matter, item, names, changed, clock)) made++
  }
  await keepPastFile($, f => ({ at: clock.today, seen: [...f.seen, ...pack.turns.map(t => t.key)] }))
  await load($)
  return { made, why: '' }
}

/** 补记花的钱单独记一行，不算到这个会话接下来那条速记头上。期间这个会话自己也记过账的，就分不清了，不动。 */
const chargePast = async ($: EngineInterface, had: number | null, total: number | null) => {
  const after = await totalSpent($)
  if (had === null || total === null || after === null || after <= total || spent !== had) return
  spent = had + after - total
  const today = await todayOf($)
  const row: CostRow = { session: PASTING, id: '', usd: after - total, ms: 0, tokens: 0, total: null, isRough: false }
  await rewrite($, `${await costFolder($)}/${today.slice(0, 7)}.jsonl`, before => before + costLine(row, { [today]: 0 }))
}

/** 本人点了头：一批一批补，后一批看得到前一批起的名字。几个会话里只有一个在补；连着两批没补成就停下，补好的都在。全补完了，日记、周记和事项页接着写。 */
const catchUp = async ($: EngineInterface) => {
  if ((await read($, past)).step === 'busy') return
  const packs = found
  if (packs === null) return lookBack($)
  if (!(await claim($, PASTING))) {
    await update($, past, p => ({ ...p, step: 'failed' as const, said: tx('另一个对话正在补记', 'another conversation is already doing this') }))
    return
  }
  await update($, past, p => ({ ...p, step: 'busy' as const, at: 0, made: 0, isStopping: false, said: '' }))
  let [made, bad, why, at] = [0, 0, '', 0]
  try {
    const clock = clockOf(await now($), await $.clock.now())
    await setWritingFor($, await root($))
    for (const pack of packs) {
      if ((await read($, past)).isStopping || bad >= 2) break
      at++
      await update($, past, p => ({ ...p, at, made }))
      // 一直占着，别的会话才知道还在补
      await $.store.set(`claim:${PASTING}`, await $.clock.now()).catch(() => {})
      const [had, total] = [spent, await totalSpent($)]
      const told = await tellPast($, pack, clock).catch((err: unknown) => ({ made: 0, why: String(err).slice(0, 120) }))
      await chargePast($, had, total).catch(() => {})
      made += told.made
      bad = told.why === '' ? 0 : bad + 1
      if (told.why !== '') why = told.why
    }
  } catch (err) {
    why = String(err).slice(0, 120)
  } finally {
    await $.store.set(`claim:${PASTING}`, 0).catch(() => {})
  }
  // 看过几批、哪几批没成，都记在文件里：再点一次，从没看过的接着来
  found = null
  if (why !== '') await note($, wx('没补记完', 'Catch-up not finished'), wx(`最近 ${PAST_DAYS} 天`, `last ${PAST_DAYS} days`), why).catch(() => {})
  await update($, past, p => ({ ...p, step: why === '' ? ('done' as const) : ('failed' as const), made, said: why }))
  await load($).catch(() => {})
  await writeIndex($).catch(() => {})
  soonMore($)
  void tend($).catch(() => {})
}
/** 本人说不用：侧边栏里不再提，设置里还有。 */
const skipPast = async ($: EngineInterface) => {
  await keepPastFile($, f => ({ ...f, at: 'off' })).catch(() => {})
  await update($, past, () => NO_PAST)
  await load($)
}

/** 还没有事项模板，而本地已经记过进展：照记录里出现过的事项建一份。 */
const seedTemplate = async ($: EngineInterface) => {
  const path = await templateOf($)
  if (await $.fs.exists(path)) return
  let file = ''
  for (const x of whole) file = addToTemplate(file, x.matter, x.item, x.day, x.title)
  if (file === '') return
  await rewrite($, path, before => (before === '' ? file : before))
  await load($)
}

/** 正在调整事项的先后时，view 里 open 的值；在哪一页点的，排好了还回哪一页。 */
const SORTING = 'sort'

/** 填进上下文的那两段。在同一个文件夹里只写一次，免得每一轮都换系统提示词；会话搬到了别的文件夹，才按新的重写。 */
const tellOf = async ($: EngineInterface) => {
  const folder = await folderOf($)
  if (told?.folder === folder) return told
  await load($)
  const { pages, catalog, more } = await read($, log)
  const rows = digestRows(pages, whole, folder, undefined, haltNow(more), await root($), talks)
  told = {
    folder,
    matters: `${wx('【现有的事项】记进展时先从这里选。', '[Existing topics] When you save notes, choose from these first. ')}${matterList(mattersHere(everything(), catalog, folder))}${nameList(namesHere(folder))}`,
    index: rows.length === 0 ? '' : `${indexGuide(await root($))}\n${rows.join('\n')}`,
  }
  return told
}

const TABS = ['day', 'week', 'matter', ...MORE_TABS] as const
const tabName = (tab: Spot['tab']) => ({ day: tx('按天', 'Day'), week: tx('按周', 'Week'), matter: tx('按事项', 'Topics'), insight: tx('洞察', 'Insights'), settings: tx('设置', 'Settings'), unlock: tx('开通', 'Unlock') })[tab]
/** 跳来跳去，最多记住这么多步。 */
const TRAIL_MOST = 10
/** 正看着的是哪儿，不带走过的路。 */
const spotOf = ({ trail: _, ...spot }: LogView): Spot => spot
const isView = (v: unknown): v is LogView => {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return ([...TABS, 'settings', ...MORE_PAGES] as readonly string[]).includes(String(o['tab'])) && ['week', 'day', 'open', 'matter', 'item'].every(k => typeof o[k] === 'string')
}

/**
 * 改侧边栏看的是哪儿（哪一页、哪一天、展开哪一条），同时存进插件自己的跨会话存储：
 * 别的会话隔几秒来对一次（keepUp），切到哪个会话，侧边栏都停在同一处。存不上不耽误这个会话照常用。
 */
export async function look($: EngineInterface, change: (v: LogView) => LogView) {
  await update($, view, change)
  await $.store.set('view', await read($, view)).catch(() => {})
}

/** 别的会话把侧边栏翻到了别处，这边跟过去。 */
const keepUp = async ($: EngineInterface) => {
  const kept = await $.store.get('view').catch(() => undefined)
  if (isView(kept) && JSON.stringify(kept) !== JSON.stringify(await read($, view))) await update($, view, () => kept)
}

/** 侧边栏往前或往后翻一周，翻不过本周。 */
const turn = async ($: EngineInterface, by: number) => {
  const today = await todayOf($)
  await look($, v => {
    const week = shiftDay(v.week === '' ? today : v.week, by)
    return { ...v, week: (weekOf(week)[0] ?? '') >= (weekOf(today)[0] ?? '') ? '' : week, day: '', open: '' }
  })
}

/** 把一件大事挪到第几位。names 是现在显示的先后。先后存在记录文件夹里，换个会话也认。 */
const place = async ($: EngineInterface, names: readonly string[], name: string, to: number) => {
  await rewrite($, `${await root($)}/.welltold/order.json`, () => `${JSON.stringify({ matters: moveTo(names, name, to) }, null, 2)}\n`)
  await load($)
}

/** 不要手动排的了，全部改回按名称排。 */
const placeByName = async ($: EngineInterface) => {
  await rewrite($, `${await root($)}/.welltold/order.json`, () => `${JSON.stringify({ matters: [] }, null, 2)}\n`)
  await load($)
}

/** 记录文件夹里由插件写的那些文件，相对路径。文件夹里别的东西不归它管。 */
const ownFiles = async ($: EngineInterface, base: string) => {
  const files = [...(await daysIn($, `${base}/${inLibrary('notes')}`)), ...(await daysIn($, `${base}/${inLibrary('journal')}`))].map(f => f.path.slice(base.length + 1))
  for (const f of await $.fs.list(`${base}/${inLibrary('topics')}`).catch(() => [])) if (f.kind === 'file' && f.name.endsWith('.md')) files.push(`${inLibrary('topics')}/${f.name}`)
  for (const f of await weeksIn($)) if (f.path.startsWith(`${base}/`)) files.push(f.path.slice(base.length + 1))
  for (const f of [inLibrary('contents'), inLibrary('names'), inLibrary('log'), inLibrary('template'), '.welltold/order.json', PAST_FILE, ...MORE_FILES]) if (await $.fs.exists(`${base}/${f}`)) files.push(f)
  for (const f of await costFiles($, `${base}/.welltold/cost`)) files.push(`.welltold/cost/${f.name}`)
  return files
}

/** Claude 放设置和对话记录的文件夹。 */
const claudeHome = async ($: EngineInterface) => (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${await $.env.get('HOME')}/.claude`
/** Claude 的设置文件。插件的配置都写在里面，一改，所有开着的会话都会照新的重新加载。 */
const settingsPath = async ($: EngineInterface) => `${await claudeHome($)}/settings.json`

/** 换上这几样配置，画面跟着重画。 */
const wear = async ($: EngineInterface, now: Prefs) => {
  prefs = now
  setLang(now.language === 'auto' ? langOf(await systemOf($)) : now.language)
  await update($, chosen, () => JSON.stringify({ ...now, shown: langNow() }))
}
/** 每次画之前看一眼配置：配置一变，画面跟着重画；刚重新加载、还没问到系统语言时，先照上次的语言画。 */
const dress = async ($: EngineInterface) => {
  const worn = await read($, chosen)
  if (worn !== '') setLang(JSON.parse(worn).shown)
}

/** 本人在配置页改了一样：这个会话马上换，再写进 Claude 的设置，别的会话随后跟着换。没写成就换回来。 */
const choose = async ($: EngineInterface, change: Partial<Prefs>) => {
  const [had, now] = [prefs, { ...prefs, ...change }]
  if (JSON.stringify(had) === JSON.stringify(now)) return
  await wear($, now)
  try {
    if (now.look !== had.look || now.language !== had.language) await showLog($)
    const path = await settingsPath($)
    await rewrite($, path, before => Object.entries(change).reduce((file, [key, value]) => withOption(file, key, value), before))
  } catch (err) {
    await wear($, had)
    await showLog($).catch(() => {})
    $.ui.toast(tx(`没改成：${String(err).slice(0, 120)}`, `Not changed: ${String(err).slice(0, 120)}`))
  }
}

/** 正在存图。连点两下时，第二下要在头一个 await 之前就挡住，读 saving 来不及。 */
let isSaving = false

/** 把一张用量卡片存成图片。存好了，按钮那儿换成一句话，过几秒再变回来；没存成的那句留久一点，好读完。 */
const saveCard = async ($: EngineInterface, name: string, picture: Omit<Parameters<typeof savePicture>[2], 'hasAddress'>) => {
  if (isSaving) return
  isSaving = true
  try {
    await update($, saving, () => ({ name, step: 'busy' as const, said: '' }))
    const said = await savePicture($, name, { ...picture, hasAddress: prefs.address }, prefs.look).catch((err: unknown) => tx(`没存成：${String(err).slice(0, 120)}`, `Not saved: ${String(err).slice(0, 120)}`))
    const now = { name, step: said === '' ? 'done' as const : 'failed' as const, said }
    await update($, saving, () => now)
    $.clock.after(said === '' ? 4_000 : 12_000, () => update($, saving, s => (s.name === name && s.step === now.step ? { name: '', step: 'idle' as const, said: '' } : s)))
  } finally {
    isSaving = false
  }
}

/** 把记录复制到另一个文件夹。那边已有的文件都不盖；同一天的进展两边都有，就合成一份。那边已经是另一种写作语言的库，就照那边的放法摆，文件里的链接跟着换。 */
const copyAll = async ($: EngineInterface, from: string, to: string) => {
  const there = writingOf(await insideOf($, to), writingNow())
  for (const f of await ownFiles($, from)) {
    const path = `${to}/${rehome(f, there)}`
    if (await $.fs.exists(path)) {
      if (!f.startsWith(`${inLibrary('notes')}/`)) continue
      const more = await $.fs.read(`${from}/${f}`)
      await rewrite($, path, had => mergeDays(had, more))
    } else if (there === writingNow()) await $.fs.copy(`${from}/${f}`, path)
    else {
      const file = rehomeLinks(await $.fs.read(`${from}/${f}`), there)
      await rewrite($, path, had => (had === '' ? file : had))
    }
  }
}

/**
 * 记录改放到另一个文件夹：先复制过去，再改 Claude 的设置。设置一改，所有开着的会话都会按新位置重新加载。
 * 原来那份不删。没搬成就返回原因，设置也不动。
 */
const relocate = async ($: EngineInterface, path: string): Promise<string> => {
  const from = await root($)
  const to = await fullPath($, path)
  if (!to.startsWith('/')) return tx('请填写完整路径，以 / 或 ~ 开头。', 'Enter a full path that starts with / or ~.')
  if (to === from) return tx('当前就是这个位置。', 'The notes are already there.')
  if (!(await isReachable($, from))) return tx(`${gone(from)}。先接好硬盘或者放回文件夹，再更改位置。`, `${gone(from)}. Reconnect the drive or put the folder back first.`)
  if (!(await isReachable($, to))) return tx(`找不到 ${to.slice(0, to.lastIndexOf('/'))}。请先建好这个文件夹；如果在外接硬盘上，请先接上硬盘。`, `Can't find ${to.slice(0, to.lastIndexOf('/'))}. Create that folder first, or connect the drive it is on.`)
  if ((await $.fs.exists(to)) && (await $.fs.stat(to)).kind !== 'dir') return tx('这是文件，不是文件夹。', 'That is a file, not a folder.')
  await copyAll($, from, to)
  await rewrite($, await settingsPath($), before => withOption(before, 'library', to))
  // 复制的时候，别的会话可能正好又记了一条：再对一遍
  await copyAll($, from, to)
  return ''
}

/** 本人确认了新位置：搬，搬完收起那一格；没搬成，原因留在那一格里。 */
const startMove = async ($: EngineInterface, path: string) => {
  if ((await read($, moving)).isBusy) return
  await update($, moving, () => ({ isOpen: true, isBusy: true, said: '' }))
  const from = await root($)
  const said = await relocate($, path).catch((err: unknown) => tx(`没改成：${String(err).slice(0, 160)}`, `Not moved: ${String(err).slice(0, 160)}`))
  await update($, moving, () => ({ isOpen: said !== '', isBusy: false, said }))
  if (said === '') {
    const to = await fullPath($, path)
    $.ui.toast(tx(`保存位置已改为 ${to}，原来的记录还在 ${from}。`, `Notes are now saved in ${to}. The old copy is still in ${from}.`))
  }
}

/** 把侧边栏里的某一条滚到眼前，没指定就滚回页头。那一条可能还没画出来：第一次没滚到，稍等再滚一次。 */
const reveal = async ($: EngineInterface, key = '') => {
  const move = () => $.ui.scroll(key === '' ? { in: LOG, to: 'start' } : { in: LOG, to: { key }, block: 'center' }).catch((err: unknown) => ({ deny: String(err) }))
  const moved = await move()
  if ('deny' in moved && moved.deny !== undefined) $.clock.after(200, () => void move())
}

const dayOfCard = (card: Card) => card.file.slice(card.file.lastIndexOf('/') + 1).replace(/\.md$/, '')

/** 在侧边栏打开记到本地的进展；给了哪一天的哪一条，就翻到那一天、展开那一条。 */
const showLog = async ($: EngineInterface, spot: { day: string; id: string } | null = null) => {
  if (spot !== null) {
    const isThisWeek = weekOf(await todayOf($)).includes(spot.day)
    await look($, () => ({ tab: 'day' as const, week: isThisWeek ? '' : spot.day, day: spot.day, open: spot.id, matter: '', item: '' }))
  }
  await load($)
  const ground = groundOf(prefs.look)
  await $.ui.open({ id: LOG, title: logTitle(), ...(ground === undefined ? {} : { backgroundColor: ground }) })
  if (spot !== null) await reveal($, `row-${spot.id}`)
}

/** 这次会话里要不要自己打开侧边栏：wait 是还没准备好，due 是该打开了，done 是打开过了。 */
let opening: 'wait' | 'due' | 'done' = 'done'

/**
 * 会话开始时自己打开一次侧边栏。会话往往先开始、窗口后接上；没有窗口时去打开，引擎会在对话里印一行 no-surface，
 * 所以等有窗口接上了再打开。打开过就不再自己打开，本人关掉了也不会又冒出来。
 */
const openOnce = async ($: EngineInterface) => {
  if (opening !== 'due' || (await $.session.surfaces()).length === 0 || opening !== 'due') return
  opening = 'done'
  await showLog($)
}

/** 从侧边栏跳回对话：把记下这条进展的那次调用滚到窗口底部，它上面就是那段回复。只有本人点了才滚得动。 */
const toChat = async ($: EngineInterface, entry: Entry) => {
  const moved = await $.ui.scroll({ to: { requestId: entry.call }, block: 'end' }).catch((err: unknown) => ({ deny: String(err) }))
  if ('deny' in moved && moved.deny !== undefined) $.ui.toast(tx('对话里找不到这一条了', "Can't find this in the conversation any more"))
}

type Drawn = Parameters<EngineInterface['ui']['resolve']>[0]

const drawLogo = ($: EngineInterface, e: Drawn) => {
  const els = $.ui.resolve(e)
  const { Text } = els
  if ('Svg' in els) {
    const Svg = els.Svg
    return <Svg source={LOGO} alt="welltold" width={18} height={18} />
  }
  return <Text color={ACCENT}>W</Text>
}

/** 一张卡片：标志、"已存到本地"、几句话，句子旁边挂凭据。card 为 null 时只画头，写好再填进来。 */
const drawCard = ($: EngineInterface, e: Drawn, card: Card | null, failed: string) => {
  const { Box, Button, Text } = $.ui.resolve(e)

  return (
    <Box flexDirection="column" borderStyle="round" paddingX={2} paddingY={1} gap={1}>
      <Box flexDirection="row" alignItems="center" gap={1}>
        {drawLogo($, e)}
        <Text dimColor>welltold</Text>
        <Box flexGrow={1} />
        {card !== null && <Button key="record" label={tx('已存到本地', 'Saved locally')} plain dimColor onPress={() => showLog($, { day: dayOfCard(card), id: card.id })} />}
      </Box>
      {card === null && <Text dimColor>{failed === '' ? '……' : failed}</Text>}
      {card !== null &&
        card.lines.map((line, i) => (
          <Box flexDirection="row" alignItems="flex-start" gap={2}>
            <Box flexGrow={1} flexShrink={1}>
              <Text>{line.text}</Text>
            </Box>
            {line.link !== null && <Button key={`proof-${i}`} label={line.link.label} onPress={() => follow($, line.link as CardLink)} />}
          </Box>
        ))}
    </Box>
  )
}

/**
 * 侧边栏里各页共用的画法：一行字、一个按钮、一条速记、一段路线怎么画，翻到哪、怎么回来。
 * shown 是读好的记录，at 是正看着哪儿。
 */
function kitOf($: EngineInterface, e: RenderInput<'Pane'>, shown: Log, at: LogView) {
  const els = $.ui.resolve(e)
  const { Box, Button, Input, Markdown, Text } = paint(els, e.surface === 'terminal' ? 'auto' : prefs.look)
  const Svg = 'Svg' in els ? els.Svg : null
  const { Link } = els
  const { bodyColumns } = e.props
  /** 一张撑满卡片的图有多宽：格数减掉边框和两边的空。 */
  const wide = Math.round(Math.max(30, bodyColumns - 4.1) * 8.4)
  const isCells = e.surface === 'terminal'
  const isNarrow = bodyColumns < 56
  /** 一块带圆角的淡底。桌面版里只有带边框的 Box 才有圆角，所以加一圈透明的边；终端里边框要多占两行，选中的只铺底色，别的不画。 */
  const soft = (color: string) =>
    !isCells ? { borderStyle: 'single', borderColor: SOFT.none, backgroundColor: color } : color === SOFT.picked ? { backgroundColor: 'promptBorder' } : {}
  /** 一张卡片的外框。 */
  const frame = { flexDirection: 'column', borderStyle: 'round', ...(isCells ? {} : { borderColor: SOFT.edge }), paddingX: 2, paddingY: 1, gap: 1 } as const
  const drawArrow = (to: keyof typeof ARROWS) => (Svg === null ? <Text dimColor>{ARROW_TEXT[to]}</Text> : <Svg source={ARROWS[to]} alt="" width={12} height={12} />)
  /** 桌面版把二十四个字以内、中间没有空格的一句当成标签，不换行，窄的时候会冲出卡片；第一个字单独套一层，就照常换行。 */
  const say = (text: string, look: { weight?: 'semibold'; color?: string; dimColor?: boolean; size?: 'caption' | 'heading' } = {}) => {
    const [first = '', ...rest] = text
    return <Text {...look}><Text {...(look.color === undefined ? {} : { color: look.color })} {...(look.dimColor === true ? { dimColor: true } : {})}>{first}</Text>{rest.join('')}</Text>
  }
  const go = (patch: Partial<LogView>) => () => look($, v => ({ ...v, ...patch }))
  /** 就在这一页里换个样子，或者点页签换一页：改完滚回页头。点页签是另起一头，走过的路不再记着。 */
  const jump = (patch: Partial<LogView>) => async () => {
    await look($, v => ({ ...(patch.tab === undefined ? v : spotOf(v)), ...patch }))
    await reveal($)
  }
  /** 从 from 那个按钮跳到另一页：记下是从哪一页、点的哪一处走的，好原路回去；再把 key 那一条（没指定就是页头）滚到眼前。 */
  const leave = (from: string, patch: Partial<LogView>, key = '') => async () => {
    await look($, v => ({ ...v, ...patch, trail: [...(v.trail ?? []), { at: spotOf(v), key: from }].slice(-TRAIL_MOST) }))
    await reveal($, key)
  }
  /** 回到上一次跳走的地方，把当时点的那一处滚到眼前。没有上一处，就去全部事项。 */
  const goBack = async () => {
    let key = ''
    await look($, v => {
      const last = v.trail?.at(-1)
      key = last?.key ?? ''
      return last === undefined ? { ...v, matter: '', item: '', open: '' } : { ...last.at, trail: (v.trail ?? []).slice(0, -1) }
    })
    await reveal($, key)
  }
  const cameFrom = at.trail?.at(-1)?.at
  const drawBack = () =>
    drawQuiet('back', cameFrom === undefined || (cameFrom.tab === 'matter' && cameFrom.matter === '') ? tx('全部事项', 'All topics') : cameFrom.tab === 'matter' ? tx(`回到 ${cameFrom.matter}`, `Back to ${cameFrom.matter}`) : tx(`回到${tabName(cameFrom.tab)}`, `Back to ${tabName(cameFrom.tab)}`), goBack, 'left')
  /** 跳到按天那一页里的这一条，翻到它那一周、展开它。 */
  const toDay = (from: string, entry: Entry) => leave(from, { tab: 'day', week: weekOf(shown.today).includes(entry.day) ? '' : entry.day, day: entry.day, open: entry.id }, `row-${entry.id}`)
  /** 跳到按事项那一页看这件大事；给了子项，就展开它的那一组、滚到眼前。 */
  const toItem = (from: string, matter: string, item: string) => leave(from, { tab: 'matter', matter, item, open: '' }, item === '' || !isFullEdition ? '' : `rules-${tag(item)}`)
  /** 这条记录来自哪：别的 agent 工具记的只写它的名字；这个工具记的再分本会话和别的会话。记录里没写来源就不说。 */
  const sourceOf = (entry: Entry) => (entry.source === '' ? '' : entry.source !== HARNESS ? entry.source : `${HARNESS} · ${entry.session === shown.session ? tx('当前对话', 'this conversation') : tx('其他对话', 'another conversation')}`)
  /** 一条记录和对话之间的那一格：标出来源；只有这个工具、这个会话记的才给"回到对话"，别的来源、别的会话的对话不在这儿，不跳。 */
  const drawChat = (entry: Entry) => {
    const from = sourceOf(entry)
    const isHere = entry.source === HARNESS && entry.session === shown.session && entry.call !== ''
    if (from === '' && !isHere) return null
    return (
      <Box flexDirection="row" alignItems="center" gap={2}>
        {from !== '' && <Text dimColor size="caption">{`${tx('来自', 'From')} ${from}`}</Text>}
        {isHere && <Button key={`chat-${entry.id}`} plain dimColor label={tx('回到对话', 'Go to conversation')} onPress={() => toChat($, entry)} />}
      </Box>
    )
  }
  /** 花费那一行小字：折算价、AI 干了多久、多少 token；一条都对不上就不占地方。 */
  const drawCost = (mine: readonly Entry[]) => {
    const cost = costOf(mine, shown.costs)
    return cost === null ? null : <Text dimColor size="caption">{costText(cost)}</Text>
  }
  /** 名字旁边的花费：和名字同一行，占名字和右边小字剩下的地方（所以宽度从 0 起），至少留得下价钱。放不下就从后面一段一段去掉，先去 token，再去用时，不留半截数字。 */
  const drawBeside = (mine: readonly Entry[], name: string, aside = '') => {
    const small = isCells ? 1 : 0.86
    const cost = costOf(mine, shown.costs)
    const parts = cost === null ? [] : costBrief(cost).split(' · ')
    const room = bodyColumns - 10 - wideOf(name, isCells) - wideOf(aside, isCells) * small
    while (parts.length > 1 && wideOf(parts.join(' · '), isCells) * small > room) parts.pop()
    return (
      <Box width={0} minWidth={Math.ceil(wideOf(parts[0] ?? '', isCells) * small)} flexGrow={1} flexShrink={1}>
        {parts.length > 0 && <Text dimColor size="caption" wrap="truncate-end">{parts.join(' · ')}</Text>}
      </Box>
    )
  }
  /** 一条速记的折算价。按事项那一页只在最上面写总数，不一条条写；展开了，正文下面有完整的一行，这儿也不写。 */
  const priceOf = (entry: Entry, isOpen: boolean) => {
    const cost = isOpen || at.tab === 'matter' ? null : costOf([entry], shown.costs)
    return cost === null ? '' : moneyText(cost.usd)
  }
  /** 行尾的小字：是别的工具记的，或者后来改过，折合多少钱。 */
  const drawAside = (entry: Entry, isOpen: boolean) => {
    const said = [entry.source === '' || entry.source === HARNESS ? '' : entry.source, fixedLabel(entry), priceOf(entry, isOpen)].filter(x => x !== '').join(' · ')
    return said === '' ? null : <Text dimColor size="caption">{said}</Text>
  }

  /** 灰色的小按钮。外面套一层 Box，桌面版里才和上下的字左边对齐。 */
  const drawQuiet = (key: string, label: string, onPress: () => unknown, to?: keyof typeof ARROWS) => (
    <Button key={key} plain label={to === undefined ? label : `${ARROW_TEXT[to]} ${label}`} onPress={onPress}>
      <Box flexDirection="row" alignItems="center" gap={isCells ? 1 : 0.6}>
        {to !== undefined && drawArrow(to)}
        <Text dimColor>{label}</Text>
      </Box>
    </Button>
  )

  /** 推翻了以前定的那几处：旧的划掉，箭头后面是新的。 */
  const drawTurn = (step: Pick<Step, 'was' | 'now'>) =>
    step.was === '' ? say(step.now) : (
      <Text>
        <Text strikethrough dimColor>{step.was}</Text>
        <Text color={ACCENT}>{' → '}</Text>
        {step.now}
      </Text>
    )

  /** 一条记录：平时只占一行，点一下在原地展开全文。stamp 是开头的时间；不在按天那一页时，展开后能跳到那一天。 */
  const drawRow = (entry: Entry, isOpen: boolean, shut = 'none', stamp = '') => (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Button key={`row-${entry.id}`} plain label={`${stamp === '' ? entry.time : stamp} ${entry.title}`} onPress={go({ open: isOpen ? shut : entry.id })}>
          {isCells ? [<Text dimColor tabular>{`${isOpen ? '▾' : '▸'} ${stamp === '' ? entry.time : stamp}`}</Text>, ` ${entry.title}`] : (
            <Box flexDirection="row" alignItems="flex-start" gap={0.6}>
              <Box height={1} alignItems="center" flexShrink={0}>{drawArrow(isOpen ? 'down' : 'right')}</Box>
              <Box flexShrink={0}>
                <Text dimColor tabular>{stamp === '' ? entry.time : stamp}</Text>
              </Box>
              <Box flexShrink={1}>{say(entry.title)}</Box>
            </Box>
          )}
        </Button>
        {drawAside(entry, isOpen)}
      </Box>
      {isOpen && (
        <Box flexDirection="column" gap={1} paddingLeft={isCells ? 2 : 1.93} {...(isCells ? {} : { paddingBottom: 0.6 })}>
          {entry.changed.map(drawTurn)}
          {entry.lines.map((line, j) => (
            <Box flexDirection="column" alignItems="flex-start" gap={1}>
              <Text>{line.text}</Text>
              {line.link !== null && <Button key={`proof-${entry.id}-${j}`} label={line.link.label} onPress={() => follow($, line.link as CardLink)} />}
            </Box>
          ))}
          {entry.note !== '' && <Text dimColor size="caption">{entry.note}</Text>}
          {entry.late !== undefined && <Text dimColor size="caption">{tx(`${shortDay(entry.late)}从对话记录里补的`, `Added on ${shortDay(entry.late)} from past conversations`)}</Text>}
          {at.tab !== 'matter' && drawCost([entry])}
          <Box flexDirection="row" alignItems="center" gap={2}>
            {stamp !== '' && <Button key={`to-day-${entry.id}`} plain dimColor label={tx('看当天速记', "See that day's notes")} onPress={toDay(`to-day-${entry.id}`, entry)} />}
            {drawChat(entry)}
          </Box>
        </Box>
      )}
    </Box>
  )
  /** 点开的一批速记：往里缩一点，看得出归上面那个“收起”管。 */
  const drawInside = (rows: ReturnType<typeof drawRow>[], isInside: boolean) => (
    <Box flexDirection="column" alignItems="flex-start" gap={isCells ? 1 : 0.6} {...(isInside ? { paddingLeft: isCells ? 2 : 1.93 } : {})}>{rows}</Box>
  )
  /** 收起来的一批速记：平时只有“N 条速记”，点开一条一行，最新的在上面。 */
  const drawRows = (fold: string, entries: readonly Entry[], stampOf: (x: Entry) => string, isAlways = false) => {
    const rows = newestFirst(entries)
    const isUnfolded = isAlways || at.open === fold || rows.some(x => x.id === at.open)
    return (
      <Box flexDirection="column" alignItems="flex-start" gap={1}>
        {!isAlways && drawQuiet(fold, isUnfolded ? tx('收起', 'Hide') : tx(`${rows.length} 条速记`, many(rows.length, 'note')), go({ open: isUnfolded ? 'none' : fold }), isUnfolded ? 'down' : 'right')}
        {isUnfolded && drawInside(rows.slice(0, ROWS_MOST).map(x => drawRow(x, at.open === x.id, isAlways ? 'none' : fold, stampOf(x))), !isAlways)}
        {isUnfolded && rows.length > ROWS_MOST && <Text dimColor>{tx(`还有更早的 ${rows.length - ROWS_MOST} 条，到“按天”里看。`, `${rows.length - ROWS_MOST} earlier notes are under Day.`)}</Text>}
      </Box>
    )
  }

  /** 谈过、还没定的那一句：颜色浅一些，和定下来的分得开。stamp 是小字里的时间。 */
  const drawTalk = (entry: Entry, stamp: string, hasChat = true) => (
    <Box key={`row-${entry.id}`} flexDirection="column" alignItems="flex-start">
      <Text dimColor size="caption">{`${tx('谈到哪了，还没定', 'Discussed, not settled')} · ${stamp}`}</Text>
      {entry.lines.map(l => say(l.text, { dimColor: true }))}
      {hasChat && drawChat(entry)}
    </Box>
  )

  /** 图里的一个点。终端里画字符，别处画圆。size 从 1 到 3；空心的是起点。 */
  const drawDot = (color: string, size = 1, isHollow = false) =>
    isCells ? (
      <Text color={color}>{isHollow ? '○' : size === 1 ? '•' : '●'}</Text>
    ) : (
      <Box flexShrink={0} borderStyle="round" borderColor={color} {...(isHollow ? {} : { backgroundColor: color })} paddingX={0} paddingY={0} width={[0.95, 1.31, 1.67][size - 1] ?? 0.95} height={[0.4, 0.55, 0.7][size - 1] ?? 0.4} />
    )
  /** 路线上的一站：左边一个点，用竖线连到下一站；右边是小字的说明和正文。 */
  const drawStop = (stop: { dot: 'from' | 'turn' | 'set' | 'now'; label: string; body: ReturnType<typeof drawTurn>; why?: string }, isLast: boolean) => (
    <Box flexDirection="row" alignItems="stretch" gap={1}>
      <Box flexDirection="column" alignItems="center" width={2} flexShrink={0}>
        <Box flexDirection="row" alignItems="center" height={1} flexShrink={0}>
          {stop.dot === 'from' ? drawDot(CALM, 1, true) : stop.dot === 'turn' ? drawDot(ACCENT) : stop.dot === 'set' ? drawDot(CALM) : drawDot('text', 2)}
        </Box>
        {!isLast && !isCells && <Box width={0.2} flexGrow={1} backgroundColor="promptBorder" />}
      </Box>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} {...(isLast ? {} : { paddingBottom: 1 })}>
        {stop.label !== '' && <Text dimColor size="caption">{stop.label}</Text>}
        {stop.body}
        {stop.why !== undefined && stop.why !== '' && say(stop.why, { dimColor: true, size: 'caption' })}
      </Box>
    </Box>
  )
  const stopOf = (step: Step, label = '') => ({ dot: step.was === '' ? ('set' as const) : ('turn' as const), label, body: drawTurn(step), why: step.why })
  const drawStops = (stops: Parameters<typeof drawStop>[0][]) => <Box flexDirection="column">{stops.map((x, i) => drawStop(x, i === stops.length - 1))}</Box>
  /** 图例：两种颜色各是什么意思。 */
  const drawLegend = (more: string) => (
    <Box flexDirection="row" alignItems="center" gap={2} flexShrink={1}>
      {([[CALM, tx('有进展', 'Progress')], [ACCENT, tx('改主意', 'Changed course')]] as const).map(([color, said]) => (
        <Box flexDirection="row" alignItems="center" gap={1} flexShrink={0}>
          {drawDot(color)}
          <Text dimColor size="caption">{said}</Text>
        </Box>
      ))}
      <Text dimColor size="caption" wrap="truncate-end">{more}</Text>
    </Box>
  )
  /** 没归到哪件事的那一组，名字跟着界面语言。 */
  const titleOf = (name: string) => (isUnsorted(name) ? tx('未归类', 'Unsorted') : name)
  /** 一件事的名字，点一下去看它。外面套一层 Box，桌面版里才和下面的字左边对齐。 */
  const drawName = (key: string, name: string) => (
    <Box flexShrink={isCells ? 0 : 1} minWidth={0}>
      <Button key={key} plain label={titleOf(name)} onPress={toItem(key, name, '')}>
        <Box>
          <Text weight="semibold" color={ACCENT} wrap="truncate-end">{titleOf(name)}</Text>
        </Box>
      </Button>
    </Box>
  )
  return { shown, at, Box, Button, Input, Link, Markdown, Svg, Text, bodyColumns, wide, isCells, isNarrow, soft, frame, drawArrow, say, go, jump, leave, goBack, cameFrom, drawBack, toDay, toItem, drawChat, drawCost, drawBeside, drawQuiet, drawTurn, drawRow, drawInside, drawRows, drawTalk, stopOf, drawDot, drawStops, drawLegend, titleOf, drawName }
}
export type Kit = ReturnType<typeof kitOf>

/** 占这几天用量的几分之几，说成一句话。只是估的，不写小数。 */
const shareText = (share: number | null) =>
  share === null ? '' : share < 0.01 ? tx('大约用掉这 7 天用量的不到 1%。', 'It should use under 1% of what you used in these 7 days.') : tx(`大约用掉这 7 天用量的 ${Math.ceil(share * 100)}%。`, `It should use about ${Math.ceil(share * 100)}% of what you used in these 7 days.`)
/**
 * “补上最近 7 天的记录”那一块。没点之前什么都不读；点了先数有多少，本人点头才请模型写。
 * 新装的人在“按天”最上面看得到，补过或者说了不用就不再出现；设置里一直有。
 */
const drawPast = ($: EngineInterface, { frame, Box, Button, Text, say, drawQuiet, shown }: Kit, now: Past, isSettings: boolean) => {
  const isNew = shown.past === '' && ![...shown.entries, ...shown.talks].some(x => (x.late ?? x.day) < shiftDay(shown.today, 1 - PAST_DAYS))
  if (!shown.isThere || (!isSettings && now.step === 'idle' && !isNew)) return null
  const shut = () => update($, past, () => NO_PAST)
  const start = (label: string) => <Button key="past-look" label={label} onPress={() => void lookBack($)} />
  const made = tx(`${now.made} 条`, many(now.made, 'note'))
  const [said, buttons] = {
    idle: [
      tx(`最近 ${PAST_DAYS} 天和 Claude 聊过、还没记下来的，可以补上。先数一数有多少，你同意了才开始写。`, `Conversations from the last ${PAST_DAYS} days that were never saved can be added now. First see how many there are; nothing is written until you say so.`),
      [start(tx('看看有多少', 'See how many')), ...(isSettings ? [] : [drawQuiet('past-skip', tx('不用了', 'No thanks'), () => skipPast($))])],
    ],
    looking: [tx(`正在看最近 ${PAST_DAYS} 天的对话……`, `Looking through the last ${PAST_DAYS} days…`), []],
    ready: [
      `${tx(`有 ${now.chats} 个对话、${now.turns} 轮还没记过。会从里面挑出定下来的事，记到当时那一天，再写成日记和周记。${shareText(now.share)}用的是你自己的 Claude 账号，对话不会发到别处。`, `${many(now.chats, 'conversation')} (${many(now.turns, 'turn')}) not saved yet. welltold will pick out what was settled, file it under the day it happened, then write the journal and weekly reviews. ${shareText(now.share)} It runs on your own Claude account, and your conversations go nowhere else.`)}`,
      [<Button key="past-go" label={tx('开始补', 'Start')} onPress={() => void catchUp($)} />, drawQuiet('past-shut', tx('先不补', 'Not now'), shut)],
    ],
    busy: [
      `${tx(`正在补第 ${Math.max(1, now.at)} 批，一共 ${now.of} 批，已经记下 ${made}。`, `Working on part ${Math.max(1, now.at)} of ${now.of}. ${made} saved so far. `)}${now.isStopping ? tx('写完这一批就停。', 'Stopping after this part.') : tx('你可以接着干别的，这个对话先别关。', 'Carry on with other things, but keep this conversation open.')}`,
      now.isStopping ? [] : [drawQuiet('past-stop', tx('停下', 'Stop'), () => update($, past, p => ({ ...p, isStopping: true })))],
    ],
    done: [
      now.made > 0
        ? `${tx(`补上了 ${made}${now.isStopping ? '，后面的没再补' : ''}。日记和周记接着自动写，过几分钟就能看到。`, `Added ${made}${now.isStopping ? ', then stopped' : ''}. The journal and weekly reviews follow on their own in a few minutes.`)}`
        : now.of === 0 ? tx(`最近 ${PAST_DAYS} 天的对话都记过了，没有要补的。`, `Nothing to add: the last ${PAST_DAYS} days are already covered.`)
        : now.isStopping ? tx('停下了，还没补出来。', 'Stopped before anything was added.') : tx('看完了，这几天的对话里没有定下来的事。', "Done. Nothing in those conversations was settled, so there's nothing to add."),
      [...(now.isStopping && now.at < now.of ? [start(tx('接着补', 'Carry on'))] : []), drawQuiet('past-shut', tx('知道了', 'OK'), shut)],
    ],
    failed: [
      `${tx(`没补完：${now.said}。`, `Not finished: ${now.said}. `)}${now.made > 0 ? tx(`已经记下的 ${made}都在。`, `The ${made} already saved are safe. `) : ''}${tx('再点一次，从没看过的接着来。', 'Try again to carry on from where it stopped.')}`,
      [start(tx('再试一次', 'Try again')), drawQuiet('past-shut', tx('先不补', 'Not now'), shut)],
    ],
  }[now.step] as [string, ReturnType<typeof start>[]]
  return (
    <Box key="past" {...frame}>
      <Box flexDirection="column" gap={0.5}>
        <Text weight="semibold">{tx(`补上最近 ${PAST_DAYS} 天的记录`, `Catch up on the last ${PAST_DAYS} days`)}</Text>
        {say(said)}
      </Box>
      {buttons.length > 0 && <Box flexDirection="row" alignItems="center" gap={2}>{buttons}</Box>}
    </Box>
  )
}

export const register: Register = (on, options) => {
  if (typeof options?.['library'] === 'string' && options['library'] !== '') library = options['library']
  isTracing = options?.['trace'] === true
  prefs = prefsOf(options ?? {})
  // 系统语言要等会话开始才问得到，头一次先当英文
  setLang(prefs.language === 'auto' ? 'en' : prefs.language)

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await wear($, prefs).catch(() => {})
    const chat = await $.session.id()
    const had = await read($, chats)
    if (!had.includes(chat)) await $.state.set(CHATS, [...had, chat], { lasts: 'transcript' }).catch(() => {})
    await load($).catch(() => {})
    await startCharging($).catch(() => {})
    await seedTemplate($).catch(() => {})
    await update($, moving, () => ({ isOpen: false, isBusy: false, said: '' }))
    await update($, saving, () => ({ name: '', step: 'idle' as const, said: '' }))
    // 补到一半重新加载过的，补好的都在，没补的再点一次接着补
    found = null
    await update($, past, () => NO_PAST)
    await $.tool.register({
      name: 'correct',
      description:
        wx(
          '改正本地记录里的某一句。只在本人指出哪句记得不对或不准时用。card 是那条记录的编号，line 是第几段（从 1 数），text 是改好的整段。',
          "Fix one paragraph in the user's local notes. Use it only when the user points out that something saved there is wrong or inaccurate. card is the id of the note, line is which paragraph (counting from 1), and text is the whole corrected paragraph.",
        ),
      inputSchema: {
        type: 'object',
        properties: { card: { type: 'string' }, line: { type: 'integer', minimum: 1 }, text: { type: 'string' } },
        required: ['card', 'line', 'text'],
      },
    }).catch(() => {})
    await $.tool.register({
      name: 'report',
      description: wx(REPORT_GUIDE, REPORT_GUIDE_EN),
      isDeferred: false,
      inputSchema: {
        type: 'object',
        properties: {
          remember: { type: 'boolean', description: wx('这一轮有没有定下来的事要记', 'whether anything was settled this turn that should be saved') },
          show: { type: 'boolean', description: wx('要不要在你接着写的那段回复下面显示这几句', 'whether to show these lines under the reply you are about to write') },
          reason: { type: 'string', description: wx('一句话说明为什么记、为什么显示或不显示', 'one sentence on why you saved this or not, and why you show it or not') },
          title: { type: 'string', description: wx('这一轮最要紧的那件定下来的事，一句完整的话，二十个字以内', 'the most important thing settled this turn, as one full sentence of 12 words or fewer') },
          matter: { type: 'string', description: wx('属于哪件大事，先从现有的大事项里选', 'the topic it belongs to; choose from the existing topics first') },
          item: { type: 'string', description: wx('这件大事下面的哪个子项，先从现有的子项里选；没有合适的填空字符串', 'the subtopic within that topic; choose from the existing ones first, or leave it empty if none fits') },
          names: {
            type: 'array',
            maxItems: 5,
            description: wx('这几句话里提到的产品、工具、公司、人、标准，以后靠名字找回这件事；没有就空数组', 'products, tools, companies, people and standards mentioned in lines, so the user can find this again by name; an empty array if there are none'),
            items: { type: 'object', properties: { name: { type: 'string', description: wx('正式的叫法，已经有的照抄', 'the official spelling, copied from the known names if it is there') }, what: { type: 'string', description: wx('十几个字说它是什么，没把握就填空字符串', 'what it is, in ten words or fewer; leave it empty if you are not sure') } }, required: ['name', 'what'] },
          },
          changed: {
            type: 'array',
            maxItems: 3,
            description: wx('这一轮推翻了以前定的哪几处；第一次定下、补充细节、照原来定的做完都不算，没有就空数组', 'earlier decisions this turn overturned; settling something for the first time, adding detail or finishing what was planned does not count; an empty array if there are none'),
            items: {
              type: 'object',
              properties: {
                from: { type: 'string', description: wx('原来定的，不超过十八个字，单独看也明白', 'what was settled before, 12 words at most, clear by itself') },
                to: { type: 'string', description: wx('现在定的，和 from 是同一个问题的两个答案，不超过十八个字', 'what is settled now, answering the same question as from, 12 words at most') },
                why: { type: 'string', description: wx('为什么改，不超过二十五个字，没说过就填空字符串', 'why it changed, 20 words at most; leave it empty if no reason was given') },
              },
              required: ['from', 'to', 'why'],
            },
          },
          lines: {
            type: 'array',
            maxItems: 3,
            items: {
              type: 'object',
              properties: {
                text: { type: 'string', description: wx('一件定下来的事：先说结论，再说为什么或者有什么变化，不超过三句', 'one thing that was settled: the outcome first, then why or what is different now, three sentences at most') },
                link: { type: 'string', description: wx('能打开核实这段话的文件的绝对路径或网址，没有就不填', 'absolute path or URL of something that proves this; leave it out if there is none') },
                label: { type: 'string', description: wx('给 link 起的几个字的名字', 'a label for the link, a few words') },
              },
              required: ['text'],
            },
          },
          talk: { type: 'string', description: wx('一件定下来的都没有，但谈的是正事、有了结果：写一两句谈到哪了；别的时候填空字符串', 'when nothing was settled but real work got somewhere: one or two sentences on where it got to; otherwise an empty string') },
        },
        required: ['remember', 'show', 'reason', 'title', 'matter', 'item', 'names', 'changed', 'lines'],
      },
    }).catch(() => {})
    // 只在这个会话第一次装上时补讲上一轮，以后重新加载不再补
    await $.command.register({ name: 'welltold', description: tx('给最近一段回复写汇报，没有阶段性进展也写', 'Write up the latest reply now, even if nothing major was decided') })
    if ((await read($, judged)).length === 0) later($, null)
    // 侧边栏：装上就打开，停在别的会话上次看的那一处；隔一阵重读一遍，别的会话新记的也能看到，输入框上方那一行也跟着变
    await $.command.register({ name: 'welltold-log', description: tx('在侧边栏打开日记和速记', 'Open your journal and notes in the sidebar') })
    await keepUp($).catch(() => {})
    opening = 'due'
    void openOnce($).catch(() => {})
    $.clock.every(30_000, () => void load($).catch(() => {}))
    $.clock.every(5_000, () => void keepUp($).catch(() => {}))
    $.clock.every(TEND_MS, () => void tend($).catch(() => {}))
    await startMore($)
    // 上次写到一半被打断的不算数
    await update($, drafting, () => ({ busy: [], failed: [] }))
    // 索引：先照现有的事项页把总目录和名字索引对一遍；再补上次没写成的、隔了天的、攒够了的
    const { pages, more } = await read($, log)
    if (pages.length > 0 || talks.length > 0 || haltNow(more) === '') await writeIndex($).catch(() => {})
    $.clock.after(1500, () => void tend($, true).catch(() => {}))
    soonMore($)

    return started
  })

  // 汇报只由主会话来做：子任务里的 agent 看不到这个工具，提示词里也就没有提醒它的那一节
  // 窗口接上了：会话开始时没有窗口、还没打开过侧边栏的，这时打开
  on('session.attach', async ($, e, next) => {
    const joined = await next(e)
    void openOnce($).catch(() => {})
    return joined
  })

  on('tool.offer', { tool: REPORT }, (_, e, next) => (e.agentId === undefined ? next(e) : { isOffered: false }))

  on('prompt.compose', async ($, e, next) => {
    const made = await next(e)
    // 只给主会话：怎么记进展的提醒，加上现有的事项和本地记录的目录
    if (!e.tools.includes(REPORT)) return made
    const { matters, index } = await tellOf($).catch(() => ({ matters: '', index: '' }))
    const mine = [
      { id: 'welltold:report', text: wx(REPORT_REMINDER, REPORT_REMINDER_EN) },
      { id: 'welltold:matters', text: matters },
      { id: 'welltold:index', text: index },
    ]
    return { sections: [...made.sections, ...mine.filter(s => s.text !== '').map(s => ({ ...s, scope: 'session' as const }))] }
  })

  // 记笔记只往本人选的文件夹里写，不用每次问；不许用的照旧不许
  on('tool.check', { tool: [REPORT, 'mcp__welltold__correct'] }, async (_, e, next) => {
    const decided = await next(e)
    return decided.decision === 'ask' ? { decision: 'allow' as const } : decided
  })

  on('tool.run', { tool: REPORT }, async ($, e) => {
    try {
      return await hear($, e as unknown as Told, e.tool_use_id)
    } catch (err) {
      return { deny: `${wx('没记成：', 'Not saved: ')}${String(err).slice(0, 120)}` }
    }
  })

  on('tool.run', { tool: 'mcp__welltold__correct' }, async ($, e) => {
    const input = e as unknown as { card?: unknown; line?: unknown; text?: unknown }
    await load($).catch(() => {})
    // 显示过的、没显示的、别的会话记的都能改：以本地文件里的那一条为准
    const entry = everything().find(x => x.id === input.card)
    const i = Number(input.line) - 1
    const text = plain(String(input.text ?? ''))
    if (entry === undefined) return { deny: wx(`本地没有编号为 ${String(input.card)} 的记录。`, `There is no note with the id ${String(input.card)}.`) }
    const old = entry.lines[i]
    if (old === undefined || text === '') return { deny: wx(`这一条只有 ${entry.lines.length} 段，或者改好的话是空的。`, `This note has only ${many(entry.lines.length, 'paragraph')}, or the corrected text is empty.`) }
    if (leaks(text)) return { deny: wx('改好的话里有疑似密码或密钥，去掉以后再调用一次。', 'The corrected text seems to contain a password or key. Take it out and call again.') }

    const lines = entry.lines.map((l, j) => (j !== i ? l : { ...l, text }))
    const at = await now($)
    // 隔天才改的带上日期，侧边栏才知道它是最近改的
    const noted = fixedNote(at.startsWith(entry.day) ? (at.split(' ')[1] ?? at) : at, i + 1, old.text)
    await rewrite($, `${await root($)}/${inLibrary('notes')}/${entry.day.slice(0, 4)}/${entry.day}.md`, before => {
      const fresh = replaceRecord(before, entry.id, recordOf({ ...entry, lines }, entry.session, noted, entry.source))
      if (fresh === before && text !== old.text) throw new Error(wx('在本地没有找到可更正的原记录。', 'the original note was not found'))
      return fresh
    })
    await update($, cards, list => list.map(c => (c.id === entry.id ? { ...c, lines } : c)))
    void load($).catch(() => {})
    tendSoon($, entry.day)
    await trace($, { at, kind: 'correct', card: entry.id, line: i + 1 })

    return { result: wx(`已改正第 ${i + 1} 段。`, `Paragraph ${i + 1} is corrected.`) }
  })

  on('command.run', { command: 'welltold' }, async $ => {
    const key = `${(await $.clock.now()).toString(36)}${(seq++).toString(36)}`
    await update($, runs, list => [...list, { key, card: null, failed: '' }].slice(-30))
    later($, null, key, await $.clock.now())

    return { text: `welltold #${key}`, isTextDisplayOnly: true }
  })

  on('command.run', { command: 'welltold-log' }, async $ => {
    await showLog($)

    return { text: tx('已在侧边栏打开。', 'Opened in the sidebar.'), isTextDisplayOnly: true }
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    // 子任务的时间和 token 也算；钱在会话的总数里，不用另加
    const endedAt = await $.clock.now()
    spans.push([endedAt - e.durationMs, endedAt])
    if (e.usage !== undefined) tokens += e.usage.input_tokens + e.usage.output_tokens + (e.usage.cache_creation_input_tokens ?? 0) + (e.usage.cache_read_input_tokens ?? 0)
    if (e.agentId !== undefined) return done
    void charge($, noted)
    noted = ''
    const isMine = hasReported
    hasReported = false
    // 这一轮记的、要显示的那张：回复现在交完了，接到它下面
    if ((await read($, cards)).some(c => c.isWaiting === true)) await update($, cards, list => list.map(({ isWaiting, ...c }) => (isWaiting === true ? { ...c, answer: tailOf(e.answer) } : c)))
    if (e.reason === 'answer' && !isMine) later($, e.durationMs, null, endedAt)

    return done
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.props.isSummary) return next(e)
    const card = (await read($, cards)).find(c => belongsTo(c, e.props.text))
    if (card === undefined) return next(e)
    await dress($)
    painted($, card.id)
    const { Box } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box marginTop={1}>{drawCard($, e, card, '')}</Box>
      </Box>
    )
  })

  // 对话里记进展的那一次调用：在它那一行下面留一个入口，点一下在侧边栏翻到这一条。回复下面已经显示了汇报的，卡片上有入口，这里不重复
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== REPORT) return next(e)
    const shown = await read($, log)
    const entry = [...shown.entries, ...shown.talks].find(x => x.source === HARNESS && x.session === shown.session && x.call !== '' && x.call === e.props.tool_use_id)
    if (entry === undefined || (await read($, cards)).some(c => c.call === entry.call)) return next(e)
    await dress($)
    const { Box, Button, Text } = $.ui.resolve(e)
    // 终端里那一行会把整张笔记的参数都印出来，换成一句话
    const row = e.surface === 'terminal' ? <Text dimColor wrap="truncate-end">{`⏺ welltold: ${entry.title}`}</Text> : await next(e)

    return (
      <Box flexDirection="column" alignItems="flex-start">
        {row}
        <Button key={`log-${entry.id}`} plain dimColor label={tx('在侧边栏查看', 'View in sidebar')} onPress={() => showLog($, { day: entry.day, id: entry.id })} />
      </Box>
    )
  })

  // 记完以后回给主会话的那段话是写给 Claude 看的，终端里不印出来；没记成的照样印
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.tool !== REPORT) return next(e)
    const shown = await read($, log)
    if (![...shown.entries, ...shown.talks].some(x => x.call !== '' && x.call === e.props.tool_use_id)) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  // 本人输入 /welltold：那条命令的输出整行换成卡片，写好之前只画卡片的头
  on('ui.render', { component: 'CommandOutput' }, async ($, e, next) => {
    if (e.props.command !== 'welltold') return next(e)
    const key = /#([0-9a-z]+)/.exec(e.props.text)?.[1]
    const run = (await read($, runs)).find(r => r.key === key)
    if (run === undefined) return next(e)
    await dress($)
    const card = (await read($, cards)).find(c => c.id === run.card)
    if (card !== undefined) painted($, card.id)

    return drawCard($, e, card ?? null, run.failed)
  })

  on('ui.render', { component: 'Pane', requestId: DOC }, async ($, e) => {
    await dress($)
    const { Box, Markdown, Text } = $.ui.resolve(e)
    const shown = await read($, doc)

    return <Box flexDirection="column">{shown === null ? <Text dimColor>{tx('还没有打开文件。', 'No file is open.')}</Text> : <Markdown text={shown.text} />}</Box>
  })

  // 输入框上方常驻的一行，只说当前这个对话：记了几条、最新一条是什么。点一下打开侧边栏，那里才是全部
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const shown = await read($, log)
    await dress($)
    // 一条都没有的新用户也看得到那句引子。记录还没读进来、文件夹找不到的时候不画：前一种会闪一下，后一种说了也记不进去
    const isReady = shown.entries.length > 0 || (shown.today !== '' && shown.isThere)
    if (e.props.hasSurvey || !isReady) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const ids = [shown.session, ...(await read($, chats))]
    const mine = shown.entries.filter(x => x.source === HARNESS && ids.includes(x.session))
    const last = mine.at(-1)
    // 一条都没定、但谈过正事的，说谈到了什么
    const talk = shown.talks.findLast(x => x.source === HARNESS && ids.includes(x.session))

    return (
      // 写上 width 不能省：没有它，桌面版会把这一行拆成“文字”和“按钮”两块重排，图标、文字、按钮就高低不齐
      <Box flexDirection="row" alignItems="center" gap="sm" width="100%">
        {drawLogo($, e)}
        {last !== undefined && (
          <Box flexShrink={0}>
            <Text dimColor>{tx(`这个对话记了 ${mine.length} 条`, `${many(mine.length, 'note')} from this chat`)}</Text>
          </Box>
        )}
        <Box flexGrow={1} flexShrink={1}>
          {/* 还没记的时候说一句引子。刚开的对话、聊了几句还没定下什么的对话都会看到，两种情况都要说得通 */}
          <Text dimColor wrap="truncate-end">{last === undefined ? (talk === undefined ? tx('尽管聊，定下来的事我来记', "Go ahead, I'll write down what you decide") : `${tx('谈到：', 'So far: ')}${talk.title}`) : `${tx('最新：', 'Latest: ')}${last.title}`}</Text>
        </Box>
        <Button key="open-log" plain dimColor label={tx('更多', 'More')} onPress={() => showLog($)} />
      </Box>
    )
  })

  // 侧边栏：同一批记录，三种看法。按天看日记和当天每件事的记录，按周看每件事这一周推进了什么，按事项看一件事从头到尾
  on('ui.render', { component: 'Pane', requestId: LOG }, async ($, e) => {
    await dress($)
    const shown = await read($, log)
    const at = await read($, view)
    const kit = kitOf($, e, shown, at)
    const { Box, Button, Input, Markdown, Svg, Text, isCells, isNarrow, soft, frame, drawArrow, say, go, jump, leave, cameFrom, drawBack, toItem, drawBeside, drawQuiet, drawRow, drawInside, drawRows, drawTalk, drawDot, stopOf, drawStops, drawLegend, titleOf, drawName } = kit
    // 指定了亮或者暗，自己铺一层底
    const ground = e.surface === 'terminal' || groundOf(prefs.look) === undefined ? {} : { backgroundColor: groundOf(prefs.look) as string, paddingY: 1 }
    const move = await read($, moving)
    const save = await read($, saving)
    const draft = await read($, drafting)
    // 刚装上或刚重新加载，本地记录还没读完：先占个位，读完会自己重画
    if (shown.today === '') {
      return (
        <Box paddingX={1} {...ground}>
          <Text dimColor>{tx('正在读本地记录……', 'Reading your notes…')}</Text>
        </Box>
      )
    }

    // 缩成小窗时只留看一眼就够的：今天记了几条，最新一条是什么
    if (e.props.placement === 'widget') {
      const last = shown.entries.at(-1)
      const today = shown.entries.filter(x => x.day === shown.today).length
      return (
        <Box flexDirection="column" gap={1} {...ground}>
          <Box flexDirection="row" alignItems="center" gap={1}>
            {drawLogo($, e)}
            <Text weight="semibold">{tx(`今天记了 ${today} 条`, `${many(today, 'note')} today`)}</Text>
          </Box>
          {last !== undefined && <Text maxLines={2}>{`${last.time} ${last.title}`}</Text>}
        </Box>
      )
    }

    const days = weekOf(at.week !== '' ? at.week : shown.today)
    const inWeek = shown.entries.filter(x => days.includes(x.day))
    const drawTurnWeek = (key: string, to: 'left' | 'right', by: number) => (
      <Button key={key} plain label={to === 'left' ? '‹' : '›'} onPress={() => turn($, by)}>
        <Box {...soft(SOFT.none)} alignItems="center" justifyContent="center" paddingX={isCells ? 1 : 0.8} paddingY={isCells ? 0 : 0.5}>{isCells ? <Text dimColor>{to === 'left' ? '‹' : '›'}</Text> : drawArrow(to)}</Box>
      </Button>
    )
    const weekNav = (
      <Box flexDirection="row" alignItems="center" gap={isCells ? 1 : 0.5}>
        <Text weight="semibold">{weekLabel(days, shown.today)}</Text>
        {drawTurnWeek('earlier', 'left', -7)}
        {at.week !== '' && drawTurnWeek('later', 'right', 7)}
        <Box flexGrow={1} />
        {at.week !== '' && drawQuiet('today', tx('回到本周', 'This week'), jump({ week: '', day: '', open: '' }))}
      </Box>
    )

    /** 图上面的星期和日期。看得最重的那一天写深写粗，还没到的写淡。 */
    const drawDate = (day: string, isStrong: boolean, size: 'caption' | 'body' = 'body') => {
      const ink = day > shown.today && !isCells ? { color: SOFT.future } : { dimColor: !isStrong }
      return [<Text size="caption" {...ink}>{weekdayOf(day)}</Text>, <Text size={size} weight={isStrong ? 'semibold' : 'regular'} {...(day > shown.today ? ink : { dimColor: size === 'caption' && !isStrong })}>{String(Number(day.slice(8)))}</Text>]
    }
    /** 那天记了几条：定下来的，加上谈过还没定的。 */
    const countOn = (day: string) => [...inWeek, ...shown.talks].filter(x => x.day === day).length
    const most = Math.max(1, ...days.map(countOn))
    /** 那天记了多少，画成一根小柱子；颜色和别处的图一个意思：那天有改主意的是陶土色。 */
    const drawBar = (count: number, day: string) => {
      const color = inWeek.some(x => x.day === day && x.changed.length > 0) ? ACCENT : CALM
      if (isCells) return count === 0 ? <Text dimColor>{day > shown.today ? '\u00a0' : '·'}</Text> : <Text color={color}>{BARS[Math.ceil((count / most) * BARS.length) - 1] ?? '█'}</Text>
      return (
        <Box flexDirection="row" alignItems="flex-end" height={1.4}>
          {count > 0 ? <Box borderStyle="single" borderColor={color} backgroundColor={color} paddingX={0} paddingY={0} width={0.6} height={0.4 + (count / most) * 0.9} /> : day <= shown.today && <Box width={0.6} height={0.1} backgroundColor={SOFT.line} />}
        </Box>
      )
    }
    /** 按天那一页的七天：每天记了多少，点一天看它。picked 是正在看的那天。 */
    const dayStrip = (picked: string) => (
      <Box flexDirection="row" alignItems="center">
        {days.map(d => {
          const count = countOn(d)
          const isPicked = d === picked
          const cell = (
            <Box flexDirection="column" alignItems="center" paddingX={isCells ? 1 : 1.2} paddingY={isCells ? 0 : 0.4} {...soft(isPicked ? SOFT.picked : SOFT.none)}>
              {drawDate(d, isPicked)}
              {drawBar(count, d)}
            </Box>
          )
          // 还没到的日子点不了
          return (
            <Box flexDirection="row" justifyContent="center" flexGrow={1} flexShrink={1} width={0}>
              {d > shown.today ? cell : <Button key={`day-${d}`} plain label={`${dayLabel(d, shown.today)}${tx(`，${count} 条`, `, ${many(count, 'note')}`)}`} onPress={go({ day: d, open: '' })}>{cell}</Button>}
            </Box>
          )
        })}
      </Box>
    )

    /** 过完的一天、一周，最上面放一张用量卡片：一张小图、一个标题、一句话。不写在干什么、花了多少钱，截图发出去也不怕。没过完的、没用过的不画。 */
    const drawFun = (span: readonly string[], when: string) => {
      const use = sumUse(span.map(d => shown.uses[d]))
      if (use === null || (span.at(-1) ?? '') >= shown.today) return null
      const card = fun(span[0] ?? '', use, span.length > 1, shown.uses)
      const size = isNarrow ? 64 : 104
      const name = `welltold-${span.length > 1 ? weekId(span[0] ?? '') : span[0]}`
      const step = save.name === name ? save.step : 'idle'
      const lines = (
        <Box flexDirection="column" gap={0.5}>
          <Text>{card.line}</Text>
          <Box flexDirection="column">
            <Text dimColor size="caption">{card.said}</Text>
            <Box flexDirection="row" alignItems="center" gap={1}>
              <Text size="caption" dimColor>
                <Text color={ACCENT}>{'●'.repeat(card.level + 1)}</Text>
                {`${'○'.repeat(4 - card.level)} ${levelName(card.level)} · ${when}`}
              </Text>
              <Box flexGrow={1} />
              {/* 手机上点了，图也是存在这台电脑里，所以手机上不给这个按钮 */}
              {e.surface === 'mobile' ? null : step === 'busy' || step === 'done' ? (
                <Box flexShrink={0}>
                  <Text size="caption" dimColor>{step === 'busy' ? tx('正在存……', 'Saving…') : tx('已存到“下载”', 'Saved to Downloads')}</Text>
                </Box>
              ) : (
                <Box flexShrink={0}>
                  <Button key="save-image" plain label={tx('存成图片', 'Save image')} onPress={() => saveCard($, name, { isWeek: span.length > 1, level: card.level, title: card.title, line: card.line, said: card.said, name: levelName(card.level), when: spanWithYear(span) })}>
                    <Box>
                      <Text size="caption" dimColor>{tx('存成图片', 'Save image')}</Text>
                    </Box>
                  </Button>
                </Box>
              )}
            </Box>
            {step === 'failed' && <Text size="caption">{save.said}</Text>}
          </Box>
        </Box>
      )
      // 边栏窄的时候，那句话放到图下面占满整行，免得挤成一窄条
      return (
        <Box key="fun" {...frame}>
          <Box flexDirection="row" alignItems="center" gap={2}>
            {Svg !== null && (
              <Box flexShrink={0}>
                <Svg source={MOODS[card.level] ?? LOGO} alt={tx(`agent 这${span.length > 1 ? '一周' : '一天'}的状态：${levelName(card.level)}`, `How busy the agent was that ${span.length > 1 ? 'week' : 'day'}: ${levelName(card.level)}`)} width={size} height={size} />
              </Box>
            )}
            <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0} {...(isNarrow ? {} : { gap: 0.5 })}>
              <Text weight="semibold" size="heading">{card.title}</Text>
              {!isNarrow && lines}
            </Box>
          </Box>
          {isNarrow && lines}
        </Box>
      )
    }

    const all = mattersOf(withTalks(shown.entries, shown.talks), shown.order.matters)
    const isPlaced = shown.order.matters.length > 0
    const movable = all.map(m => m.name).filter(n => !isUnsorted(n))
    const canSort = movable.length > 1
    const isSorting = canSort && at.open === SORTING
    // 页签下面跟着页签一起留在原处的那几行：哪一周、哪一天
    let head = null
    let body = <Box />
    if ((MORE_PAGES as readonly string[]).includes(at.tab)) {
      body = await drawMoreTab($, kit)
    } else if (isSorting) {
      body = (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" alignItems="center" gap={1}>
            <Box flexGrow={1} flexShrink={1}>
              <Text dimColor>{tx('三个页签都按这个顺序排；同一件事，新的在前。', 'All three tabs use this order. Within a topic, newest first.')}</Text>
            </Box>
            {isPlaced && <Button key="by-name" plain dimColor label={tx('恢复按名称排序', 'Sort by name')} onPress={() => placeByName($)} />}
          </Box>
          {movable.map((name, i) => {
            const key = tag(`/${name}`)
            return (
              <Box {...frame} flexDirection="row" alignItems="center">
                <Box flexGrow={1} flexShrink={1} width={0}>
                  {say(name, { weight: 'semibold', color: ACCENT })}
                </Box>
                {i > 1 && <Button key={`first-${key}`} plain dimColor label={tx('移到最前', 'Move to top')} onPress={() => place($, movable, name, 0)} />}
                {i > 0 && <Button key={`up-${key}`} label={tx('上移', 'Up')} onPress={() => place($, movable, name, i - 1)} />}
                {i < movable.length - 1 && <Button key={`down-${key}`} label={tx('下移', 'Down')} onPress={() => place($, movable, name, i + 1)} />}
              </Box>
            )
          })}
        </Box>
      )
    } else if (at.tab === 'week') {
      const groups = mattersOf(inWeek, shown.order.matters)
      const sorted = groups.filter(g => !isUnsorted(g.name))
      const loose = inWeek.filter(x => x.matter === '')
      const id = weekId(days[0] ?? '')
      const week = shown.weeks.find(w => w.id === id)
      const isNow = days.includes(shown.today)
      const failed = draft.failed.find(f => f.day === id)?.why ?? ''
      // 上一周没做完、这一周又没进展的，挑几件列在最后，免得忘了
      const idle = leftOver([...shown.entries, ...shown.talks], shown.weeks, days[0] ?? '')
      const stampOf = (x: Entry) => `${weekName(x.day)} ${x.time}`
      // 名字那一列只留到最长的名字那么宽，点才离名字不远；地方不够时名字先让，图占一半多
      const nameColumn = { width: Math.max(0, ...sorted.map(g => wideOf(g.name, isCells))) + 3, flexShrink: 1, minWidth: 0 } as const
      const dayColumns = { flexDirection: 'row', flexGrow: 1, flexShrink: 0, width: 0, minWidth: '58%' } as const
      head = weekNav
      body = (
        <Box flexDirection="column" gap={1}>
          {drawFun(days, weekLabel(days, shown.today).replace(/^.* · /, ''))}
          {inWeek.length === 0 && <Text dimColor>{isNow ? tx('本周还没有速记。', 'No notes this week yet.') : tx('这一周没有速记。', 'No notes that week.')}</Text>}
          {sorted.length > 0 && (
            <Box {...frame} gap={0} paddingX={1}>
              <Box flexDirection="row" alignItems="center" paddingX={1} paddingBottom={isCells ? 0 : 0.6}>
                <Box {...nameColumn} />
                <Box {...dayColumns}>
                  {days.map(d => {
                    const cell = <Box flexDirection="column" alignItems="center" paddingX={isCells ? 0 : isNarrow ? 0.35 : 1} paddingY={isCells ? 0 : 0.2} {...soft(d === shown.today ? SOFT.picked : SOFT.none)}>{drawDate(d, d === shown.today, 'caption')}</Box>
                    return (
                      <Box flexDirection="row" justifyContent="center" flexGrow={1} flexShrink={1} width={0}>
                        {d > shown.today ? cell : <Button key={`day-${d}`} plain label={`${dayLabel(d, shown.today)}${tx(`，${inWeek.filter(x => x.day === d).length} 条`, `, ${many(inWeek.filter(x => x.day === d).length, 'note')}`)}`} onPress={leave(`day-${d}`, { tab: 'day', day: d, open: '' })}>{cell}</Button>}
                      </Box>
                    )
                  })}
                </Box>
              </Box>
              {sorted.map((g, n) => {
                const daily = days.map(d => inWeek.filter(x => x.matter === g.name && x.day === d))
                const [from, to] = [daily.findIndex(x => x.length > 0), daily.findLastIndex(x => x.length > 0)]
                /** 两天之间连一条线，看得出这件事断没断。 */
                const line = (isDrawn: boolean) => (isCells ? null : <Box flexGrow={1} height={0.1} {...(isDrawn ? { backgroundColor: SOFT.line } : {})} />)
                return (
                  <Box key={`lane-${tag(g.name)}`} flexDirection="row" alignItems="center" paddingX={isCells ? 1 : 0.89} {...(isCells ? {} : { ...soft(n % 2 === 0 ? SOFT.band : SOFT.none), paddingY: 0, height: 1.6, hover: { backgroundColor: SOFT.picked } })}>
                    <Box {...nameColumn} paddingRight={1}>
                      <Text wrap="truncate-end">{g.name}</Text>
                    </Box>
                    <Box {...dayColumns}>
                      {daily.map((mine, i) => {
                        const cell = (
                          <Box flexDirection="row" alignItems="center" justifyContent="center" flexGrow={1} height={isCells ? 1 : 1.2}>
                            {line(i > from && i <= to)}
                            {mine.length > 0 && drawDot(mine.some(x => x.changed.length > 0) ? ACCENT : CALM, mine.length > 5 ? 3 : mine.length > 1 ? 2 : 1)}
                            {line(i >= from && i < to)}
                          </Box>
                        )
                        // 整格都能点，不用对准那个小点
                        return (
                          <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0}>
                            {mine.length === 0 ? cell : (
                              <Button key={`dot-${tag(g.name)}-${i}`} plain label={tx(`${g.name}，${weekName(days[i] ?? '')} ${mine.length} 条`, `${g.name}, ${weekName(days[i] ?? '')}, ${many(mine.length, 'note')}`)} onPress={leave(`dot-${tag(g.name)}-${i}`, { tab: 'day', day: days[i] ?? '', open: '' }, `dm-${tag(g.name)}`)}>{cell}</Button>
                            )}
                          </Box>
                        )
                      })}
                    </Box>
                  </Box>
                )
              })}
              <Box flexDirection="row" alignItems="center" gap={1} paddingX={1} paddingTop={isCells ? 1 : 0.8}>
                {drawLegend(tx('点越大，条数越多', 'Bigger dot, more notes'))}
                <Box flexGrow={1} />
                {week !== undefined && week.own !== '' && drawQuiet('weekly', tx('看周记', 'Weekly review'), () => follow($, { label: tx(`${weekLabel(days, shown.today)}的周记`, `Weekly review, ${weekLabel(days, shown.today)}`), target: week.own, kind: 'doc' }))}
              </Box>
            </Box>
          )}
          {draft.busy.includes(id) && <Text dimColor>{tx('正在归纳……', 'Summarizing…')}</Text>}
          {failed !== '' && !draft.busy.includes(id) && <Text dimColor>{tx(`有几件事归纳失败：${failed}。过一会儿自动重试。`, "Some topics couldn't be summarized. It will retry shortly.")}</Text>}
          {sorted.map(g => {
            const mine = inWeek.filter(x => x.matter === g.name)
            const part = week?.parts.find(p => p.name === g.name)
            const isNew = !shown.entries.some(x => x.matter === g.name && x.day < (days[0] ?? ''))
            const newLabel = isNow ? tx('本周新增', 'New this week') : tx('当周新增', 'New that week')
            // 还没归纳出来的，先照速记摆：推翻过什么，最新一条是什么
            const steps = part?.steps ?? mine.flatMap(x => x.changed).slice(-4)
            const now = part?.now ?? g.last.title
            return (
              <Box {...frame}>
                <Box flexDirection="row" alignItems="center" gap={1}>
                  {drawName(`wm-${tag(g.name)}`, g.name)}
                  {drawBeside(mine, g.name, isNew ? newLabel : '')}
                  {isNew && (
                    <Box flexShrink={0}>
                      <Text dimColor size="caption">{newLabel}</Text>
                    </Box>
                  )}
                </Box>
                {drawStops([
                  ...(part === undefined || part.before === '' ? [] : [{ dot: 'from' as const, label: isNow ? tx('截至上周', 'As of last week') : `${tx('截至', 'As of')} ${shortDay(shiftDay(days[0] ?? '', -1))}`, body: say(part.before) }]),
                  ...steps.map(x => stopOf(x)),
                  { dot: 'now' as const, label: isNow ? tx('目前', 'Now') : `${tx('截至', 'As of')} ${shortDay(days.at(-1) ?? '')}`, body: say(now, { weight: 'semibold' }) },
                ])}
                {drawRows(`wrows-${tag(g.name)}`, mine, stampOf)}
              </Box>
            )
          })}
          {idle.length > 0 && inWeek.length > 0 && (
            <Box {...frame}>
              <Text weight="semibold">{isNow ? tx('上周没做完，本周没进展', 'Unfinished last week, untouched this week') : tx('前一周没做完，当周没进展', 'Unfinished the week before, untouched that week')}</Text>
              {idle.map(p => (
                <Box flexDirection="column">
                  <Button key={`idle-${tag(p.name)}`} plain label={p.name} onPress={toItem(`idle-${tag(p.name)}`, p.name, '')}>
                    <Box>
                      <Text wrap="truncate-end">{p.name}</Text>
                    </Box>
                  </Button>
                  {say(p.now, { dimColor: true, size: 'caption' })}
                </Box>
              ))}
            </Box>
          )}
          {loose.length > 0 && (
            <Box flexDirection="column" alignItems="flex-start" gap={1}>
              <Text dimColor>{tx('未归类：', 'Unsorted:')}</Text>
              {drawRows('wrows-loose', loose, stampOf)}
            </Box>
          )}
        </Box>
      )
    } else if (at.tab === 'matter' && [...shown.entries, ...shown.talks].some(x => nameOf(x.matter) === at.matter)) {
      const whole = shown.entries.filter(x => nameOf(x.matter) === at.matter)
      const talk = talkOf(at.matter, shown.talks, whole)
      const story = drawTopic($, kit, whole, talk)
      body = (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" alignItems="center">
            {drawBack()}
          </Box>
          <Box flexDirection="column">
            <Box flexDirection="row" alignItems="center" gap={1}>
              <Box flexShrink={1}>
                <Text weight="semibold" size={isNarrow ? 'heading' : 'title'} color={ACCENT}>{titleOf(at.matter)}</Text>
              </Box>
              {drawBeside(whole, at.matter)}
            </Box>
            {story.what !== '' && <Text dimColor>{story.what}</Text>}
          </Box>
          {story.lead}
          {story.parts}
          {!story.isWritten && talk !== undefined && <Box {...frame}>{drawTalk(talk, shortDay(talk.day))}</Box>}
          {whole.length > 0 && drawRows('all', whole, x => `${shortDay(x.day)} ${x.time}`, !story.isWritten)}
        </Box>
      )
    } else if (at.tab === 'matter') {
      const sorted = all.filter(m => !isUnsorted(m.name))
      const loose = all.find(m => isUnsorted(m.name))
      // 连这一周算在内的四周，一格一天，各行上下对齐
      const start = shiftDay(weekOf(shown.today)[0] ?? '', -21)
      const span = Array.from({ length: 28 }, (_, i) => shiftDay(start, i))
      body = (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" alignItems="center" flexWrap="wrap" justifyContent="space-between" gap={1}>
            <Text dimColor>{all.length === 0 ? tx('还没有速记。', 'No notes yet.') : tx(`${sorted.length} 件事，${isPlaced ? '手动排序' : '按名称排序'}`, `${many(sorted.length, 'topic')}, ${isPlaced ? 'in your order' : 'sorted by name'}`)}</Text>
            {sorted.length > 0 && drawLegend(tx('一格一天', 'One square, one day'))}
          </Box>
          {sorted.length > 0 && !isCells && (
            <Box flexDirection="row" paddingX={2}>
              {[0, 7, 14, 21].map(i => (
                <Box width="25%" flexShrink={0}>
                  <Text dimColor size="caption">{shortDay(span[i] ?? '')}</Text>
                </Box>
              ))}
            </Box>
          )}
          {sorted.map(m => {
            const mine = shown.entries.filter(x => x.matter === m.name)
            const talk = talkOf(m.name, shown.talks, mine)
            const still = daysApart(m.last.day, shown.today)
            const ago = still <= 0 ? tx('今天', 'today') : still === 1 ? tx('昨天', 'yesterday') : tx(`${still} 天前`, `${still} days ago`)
            const colors = span.map(d => {
              const that = mine.filter(x => x.day === d)
              return that.some(x => x.changed.length > 0) ? ACCENT : that.length > 0 ? CALM : ''
            })
            return (
              <Box {...frame}>
                <Box flexDirection="row" alignItems="center" gap={1}>
                  {drawName(`m-${tag(m.name)}`, m.name)}
                  {drawBeside(mine, m.name, ago)}
                  <Box flexShrink={0}>
                    <Text dimColor size="caption">{ago}</Text>
                  </Box>
                </Box>
                {mine.length > 0 && say(nowOf(shown, m.name, mine) || (mine.at(-1)?.title ?? ''))}
                {talk !== undefined && drawTalk(talk, shortDay(talk.day), false)}
                {mine.length === 0 ? null : isCells ? (
                  <Text>{colors.map((c, i) => ((span[i] ?? '') > shown.today ? ' ' : c === '' ? <Text dimColor>·</Text> : <Text color={c}>■</Text>))}</Text>
                ) : (
                  <Box flexDirection="row" gap={0.3}>
                    {colors.map((c, i) => (
                      <Box flexGrow={1} width={0.5} height={0.45} paddingX={0} paddingY={0} {...soft((span[i] ?? '') > shown.today ? SOFT.ahead : c === '' ? SOFT.track : c)} {...(c === '' ? {} : { borderColor: c })} />
                    ))}
                  </Box>
                )}
              </Box>
            )
          })}
          {loose !== undefined && (
            <Box flexDirection="row" alignItems="center">
              {drawQuiet(`m-${tag(loose.name)}`, tx(`另有 ${loose.count} 条未归类`, `${many(loose.count, 'unsorted note')}`), toItem(`m-${tag(loose.name)}`, loose.name, ''), 'right')}
            </Box>
          )}
        </Box>
      )
    } else if (at.tab === 'settings') {
      /** 几个里选一个，选中的铺一块淡底，和页签一个样。 */
      const drawChoice = <K extends keyof Prefs>(key: K, title: string, hint: string, names: Partial<Record<`${Prefs[K]}`, string>>, now: Prefs[K] = prefs[key]) => (
        <Box flexDirection="column" gap={isCells ? 0 : 0.5}>
          <Text weight="semibold">{title}</Text>
          <Box flexDirection="row" alignItems="center" flexWrap="wrap" gap={isCells ? 1 : 0.4}>
            {PREFS[key].map(value => ({ value, name: names[`${value}`] })).filter(x => x.name !== undefined).map(({ value, name }) => (
              <Box flexShrink={0}>
                <Button key={`set-${key}-${value}`} plain label={name ?? ''} onPress={() => choose($, { [key]: value })}>
                  <Box paddingX={isCells ? 1 : 1.25} paddingY={isCells ? 0 : 0.3} {...soft(now === value ? SOFT.picked : SOFT.none)}>
                    <Text weight={now === value ? 'bold' : 'regular'} dimColor={now !== value}>{name}</Text>
                  </Box>
                </Button>
              </Box>
            ))}
          </Box>
          {say(hint, { dimColor: true, size: 'caption' })}
        </Box>
      )
      body = (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" alignItems="center">{drawBack()}</Box>
          {drawAccount($, kit)}
          {drawPast($, kit, await read($, past), true)}
          <Box {...frame} gap={1.4}>
            {drawChoice('model', tx('用哪个模型写', 'Writing model'), isFullEdition ? tx('日记、周记、事项页和洞察都用它写，换了以后新写的才用。每条速记由当前对话自己写，不受影响。', 'Writes the journal, weekly reviews, topic pages and insights. Applies to new writing only. Each note is written by the conversation itself.') : tx('日记和周记都用它写，换了以后新写的才用。每条速记由当前对话自己写，不受影响。', 'Writes the journal and weekly reviews. Applies to new writing only. Each note is written by the conversation itself.'), { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' })}
            {drawChoice('language', tx('界面语言', 'Language'), tx('只换界面上的字，记下的内容还是原来的语言。', 'Changes the interface only. Your notes stay in the language they were written in.'), { zh: '中文', en: 'English' }, langNow())}
            {!isCells && drawChoice('look', tx('侧边栏颜色', 'Sidebar colors'), tx('只换这个侧边栏，Claude 窗口别处不变。', 'Changes this sidebar only, not the rest of Claude.'), { auto: tx('跟随 Claude', 'Match Claude'), light: tx('亮', 'Light'), dark: tx('暗', 'Dark') })}
            {drawChoice('address', tx('图片上带网址', 'Web address on saved images'), tx('用量卡片存成图片时，角上写不写 welltold.mimimigu.com。', 'Whether welltold.mimimigu.com appears in the corner when you save a usage card as an image.'), { true: tx('带', 'On'), false: tx('不带', 'Off') })}
            <Box flexDirection="column" gap={isCells ? 0 : 0.5}>
              <Text weight="semibold">{tx('保存位置', 'Where notes are saved')}</Text>
              <Box flexDirection="row" alignItems="center" gap={1}>
                <Box flexGrow={1} flexShrink={1}>
                  <Text>{shown.base}</Text>
                </Box>
                {!move.isOpen && drawQuiet('move', tx('更改', 'Change'), async () => {
                  typed = shown.base
                  await update($, moving, () => ({ isOpen: true, isBusy: false, said: '' }))
                })}
              </Box>
              {move.isOpen && (
                <Box flexDirection="column" gap={1}>
                  <Input key="move-to" value={typed === '' ? shown.base : typed} submitLabel={tx('确定', 'Move')} onInput={v => void (typed = v)} onSubmit={v => startMove($, v)} />
                  <Text dimColor size="caption">{tx('现有记录会复制到新位置，原来的保留；新位置已有的文件不会被覆盖。', 'Your notes are copied to the new place and the old copy is kept. Files already there are not overwritten.')}</Text>
                  {move.said !== '' && <Text>{move.said}</Text>}
                  {move.isBusy ? (
                    <Text dimColor>{tx('正在复制……', 'Copying…')}</Text>
                  ) : (
                    <Box flexDirection="row" alignItems="center" gap={2}>
                      <Button key="move-go" label={tx('确定', 'Move')} onPress={() => startMove($, typed)} />
                      <Button key="move-off" plain dimColor label={tx('取消', 'Cancel')} onPress={() => update($, moving, () => ({ isOpen: false, isBusy: false, said: '' }))} />
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          </Box>
          <Box flexDirection="row" paddingX={1}>{drawQuiet('help', tx(`有问题？写信给 ${SUPPORT}`, `Questions? Email ${SUPPORT}`), () => openLink($, `mailto:${SUPPORT}`))}</Box>
        </Box>
      )
    } else {
      const picked = days.includes(at.day) ? at.day : ([...inWeek, ...shown.talks.filter(x => days.includes(x.day))].map(x => x.day).sort().at(-1) ?? (days.includes(shown.today) ? shown.today : (days.at(-1) ?? '')))
      const entries = inWeek.filter(x => x.day === picked)
      const talked = shown.talks.filter(x => x.day === picked)
      // 当天只谈过、没定下来的事，排在有决定的后面
      const listed = mattersOf([...entries, ...talked], shown.order.matters)
      const isMade = (name: string) => entries.some(x => nameOf(x.matter) === name)
      const groups = [...listed.filter(g => isMade(g.name)), ...listed.filter(g => !isMade(g.name))]
      const diary = shown.briefs.find(b => b.day === picked)
      // 本人自己写的日记不搬进侧边栏，给一个入口；当时记下的照常展开
      const isOwn = diary?.isOwn === true
      const brief = isOwn ? undefined : diary
      const isBusy = draft.busy.includes(picked)
      const failed = draft.failed.find(f => f.day === picked)?.why ?? ''
      const added = entries.length - (brief?.count ?? 0)
      // 归纳是自动写、自动更新的，平时不提它；正在写、还没有、或者有新记的还没归纳进来，才说一声
      const state = isBusy ? tx('，正在归纳……', ', summarizing…') : isOwn ? '' : brief === undefined ? tx('，还没归纳', ', not summarized yet') : added > 0 ? tx(`，最新 ${added} 条还没归纳`, `, ${added} new not summarized yet`) : ''
      // 日记里有、这一天的事项里却对不上名字的那几节，放在最上面，免得丢
      const loose = (brief?.sections ?? []).filter(x => !groups.some(g => g.name === x.name))
      head = (
        <Box flexDirection="column" gap={1}>
          {cameFrom !== undefined && <Box flexDirection="row" alignItems="center">{drawBack()}</Box>}
          {weekNav}
          {dayStrip(picked)}
        </Box>
      )
      body = (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" alignItems="center" gap={1}>
            <Box flexShrink={0}>
              <Text weight="semibold">{dayLabel(picked, shown.today)}</Text>
            </Box>
            {entries.length + talked.length > 0 && (
              <Text dimColor>
                {[
                  ...(entries.length > 0 ? [`${tx(`${entries.length} 条速记`, many(entries.length, 'note'))}${state}`] : []),
                  ...(talked.length > 0 ? [tx(`${entries.length > 0 ? '另有 ' : ''}${talked.length} 件谈过没定`, `${talked.length} discussed, not settled`)] : []),
                ].join(tx('，', ', '))}
              </Text>
            )}
            <Box flexGrow={1} />
            {isOwn && drawQuiet('diary', tx('看日记', 'Journal'), () => follow($, { label: tx(`${shortDay(picked)}的日记`, `Journal, ${shortDay(picked)}`), target: `${shown.base}/${inLibrary('journal')}/${picked.slice(0, 4)}/${picked}.md`, kind: 'doc' }))}
          </Box>
          {drawPast($, kit, await read($, past), false)}
          {drawFun([picked], shortDay(picked))}
          {entries.length === 0 && talked.length === 0 && <Text dimColor>{tx('当天没有速记。', 'No notes that day.')}</Text>}
          {failed !== '' && !isBusy && <Text dimColor>{tx(`当天归纳失败：${failed}。过一会儿自动重试。`, "This day couldn't be summarized. It will retry shortly.")}</Text>}
          {loose.map(x => (
            <Box flexDirection="column" gap={1}>
              <Text weight="semibold">{x.name}</Text>
              <Markdown text={[x.text, ...x.items.map(i => `**${i.name}** ${i.text}`)].filter(t => t !== '').join('\n\n')} />
            </Box>
          ))}
          {groups.map(g => {
            const mine = entries.filter(x => nameOf(x.matter) === g.name)
            const told = brief?.sections.find(x => x.name === g.name)
            const parts = itemsOf(mine)
            // 日记里写了、这一天的记录里却对不上名字的子项，接在这件大事的最后
            const extra = (told?.items ?? []).filter(x => !parts.some(it => it.name === x.name))
            return (
              <Box {...frame}>
                <Box flexDirection="row" alignItems="center" gap={1}>
                  {drawName(`dm-${tag(g.name)}`, g.name)}
                  {mine.length > 0 && drawBeside(mine, g.name, tx(`${mine.length} 条`, many(mine.length, 'note')))}
                  {mine.length > 0 && (
                    <Box flexShrink={0}>
                      <Text dimColor size="caption">{tx(`${mine.length} 条`, many(mine.length, 'note'))}</Text>
                    </Box>
                  )}
                </Box>
                {parts.map((it, n) => {
                  const text = it.name === '' ? (told?.text ?? '') : (told?.items.find(x => x.name === it.name)?.text ?? '')
                  const rows = newestFirst(mine.filter(x => x.item === it.name))
                  // 有归纳就先读归纳，当时一条条记的收起来，要看再展开；从别处跳到某一条时自动展开
                  const fold = `rows-${tag(`${g.name}/${it.name}`)}`
                  const isUnfolded = brief === undefined || at.open === fold || rows.some(x => x.id === at.open)
                  return (
                    <Box flexDirection="column" gap={0.6} {...(n > 0 && !isCells ? { paddingTop: 0.6 } : {})}>
                      {it.name !== '' && (
                        <Box flexDirection="row" alignItems="center" gap={1}>
                          <Button key={`di-${tag(`${g.name}/${it.name}`)}`} plain label={it.name} onPress={toItem(`di-${tag(`${g.name}/${it.name}`)}`, g.name, it.name)}>
                            <Box>
                              <Text weight="medium">{it.name}</Text>
                            </Box>
                          </Button>
                          {parts.length > 1 && isHigh(costOf(rows, shown.costs)) && drawBeside(rows, it.name)}
                        </Box>
                      )}
                      {text !== '' && <Markdown text={text} />}
                      {brief !== undefined && <Box flexDirection="row">{drawQuiet(fold, isUnfolded ? tx('收起', 'Hide') : tx(`${rows.length} 条速记`, many(rows.length, 'note')), go({ open: isUnfolded ? 'none' : fold }), isUnfolded ? 'down' : 'right')}</Box>}
                      {isUnfolded && drawInside(rows.map(x => drawRow(x, at.open === x.id, brief === undefined ? 'none' : fold)), brief !== undefined)}
                    </Box>
                  )
                })}
                {extra.map(x => (
                  <Box flexDirection="column" gap={0.6}>
                    <Text weight="medium">{x.name}</Text>
                    <Markdown text={x.text} />
                  </Box>
                ))}
                {talked.filter(x => nameOf(x.matter) === g.name).map(x => (
                  <Box flexDirection="column" gap={0.6} {...(mine.length > 0 && !isCells ? { paddingTop: 0.6 } : {})}>
                    {x.item !== '' && <Text weight="medium">{x.item}</Text>}
                    {drawTalk(x, x.time)}
                  </Box>
                ))}
              </Box>
            )
          })}
        </Box>
      )
    }

    // 上面的标题、页签、日期和最下面那行留在原处，只滚中间的记录。桌面版还不认 overflowY，仍是整页一起滚；窗口太矮时也整页滚，不然中间没地方了
    const isRoomy = e.props.scroll.bodyRows >= 24
    return (
      <Box flexDirection="column" gap={1} paddingX={1} {...ground}>
        <Box flexDirection="row" alignItems="center" gap={1}>
          {drawLogo($, e)}
          <Text weight="semibold">{logTitle()}</Text>
          <Box flexGrow={1} />
          <Text dimColor size="caption">{tx(`共 ${shown.entries.length} 条`, many(shown.entries.length, 'note'))}</Text>
          {at.tab !== 'settings' && drawQuiet('settings', tabName('settings'), leave('settings', { tab: 'settings', matter: '', item: '', open: '' }))}
        </Box>
        <Box flexDirection="row" alignItems="center" gap={1}>
          {TABS.map(key => [key, tabName(key)] as const).map(([key, label]) => (
            <Box flexShrink={0}>
              <Button key={`tab-${key}`} plain label={label} onPress={jump({ tab: key, matter: '', item: '', open: '' })}>
                <Box paddingX={isCells ? 2 : 1.25} paddingY={isCells ? 0 : 0.3} {...soft(at.tab === key ? SOFT.picked : SOFT.none)}>
                  <Text weight={at.tab === key ? 'bold' : 'regular'} dimColor={at.tab !== key}>{label}</Text>
                </Box>
              </Button>
            </Box>
          ))}
          <Box flexGrow={1} />
          {canSort && at.tab !== 'settings' && !(MORE_PAGES as readonly string[]).includes(at.tab) && (isSorting ? <Button key="sort" label={tx('完成', 'Done')} onPress={jump({ open: '' })} /> : drawQuiet('sort', tx('调整顺序', 'Reorder'), jump({ open: SORTING })))}
        </Box>
        {!shown.isThere && <Text>{tx(`${gone(shown.base)}。找到之前，新的速记存不进去；找到后自动恢复。`, `${gone(shown.base)}. New notes can't be saved until it is back.`)}</Text>}
        {head}
        <Box flexDirection="column" {...(isRoomy ? { overflowY: 'scroll' } : {})}>
          {body}
        </Box>
      </Box>
    )
  })
}
