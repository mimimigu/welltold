import type { SessionMessage } from 'claude-code'
import { at as placeOf, inIndex, list, many, tx, wx } from './lang'
import type { Brief, Card, CardLine, CardLink, Cost, CostRow, Entry, Matter, Name, Order, Page, Step, Week, WeekPart } from '../types'

export const squash = (s: string) => s.replace(/\s+/g, '')

/** 短指纹：同样的字得到同样的六位。 */
export const tag = (text: string) => {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return h.toString(36).padStart(6, '0').slice(-6)
}

/** 记住回复的结尾，用来认出该把讲解放在哪一段后面。 */
export const tailOf = (s: string) => squash(s).slice(-200)

export const belongsTo = (card: Card, text: string) => {
  const t = squash(text)
  if (t === '') return false
  return t.length >= 20 ? tailOf(t) === card.answer || card.answer.endsWith(t) : t === card.answer
}

const NOT_SPOKEN =
  /^\s*(This session is being continued from a previous conversation|\[SYSTEM NOTIFICATION|\[Request interrupted|Another Claude session sent a message|<side-sessions-event|<ci-monitor-event)/

/** Project 里发来的消息外面包着一层，里面可能还有别的 agent 说的话：只取人说的那几句。 */
const unwrapped = (s: string) =>
  /^\s*<wake\b/.test(s)
    ? [...s.matchAll(/<message\b([^>]*)>([\s\S]*?)<\/message>/g)]
        .filter(m => /\bfrom="human"/.test(m[1] ?? ''))
        .map(m => (m[2] ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&'))
        .join('\n')
    : s

/** 去掉系统塞进来的内容，只留本人打的字；在输入框里直接跑的命令也不算。 */
export const spoken = (s: string) => {
  const text = unwrapped(s)
    .replace(/<(system-reminder|task-notification|agent-message|local-command-[a-z]+|command-[a-z]+|bash-[a-z]+)\b[\s\S]*?<\/\1[^>]*>/g, '')
    .trim()
  return NOT_SPOKEN.test(text) ? '' : text
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '……' : s)

export type Material = { request: string; text: string; answer: string; tools: number; candidates: CardLink[] }

const DOC = /\.(md|txt)$/i
const OPENABLE = /\.(html?|png|jpe?g|svg|pdf)$/i

export const linkOf = (raw: string, label: string, cwd: string): CardLink | null => {
  let t = raw.trim().replace(/^<|>$/g, '')
  if (/^https?:\/\//i.test(t)) return { label, target: t, kind: 'open' }
  if (/^file:\/\//i.test(t)) t = t.replace(/^file:\/\//i, '')
  else if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('#')) return null
  try {
    t = decodeURIComponent(t)
  } catch {
    // 路径里本来就有百分号，照原样用
  }
  t = t.replace(/:\d+$/, '')
  if (!t.startsWith('/')) t = `${cwd}/${t}`
  if (t.includes('/../') || t.startsWith('/private/tmp/') || t.startsWith('/tmp/')) return null
  if (DOC.test(t)) return { label, target: t, kind: 'doc' }
  return OPENABLE.test(t) ? { label, target: t, kind: 'open' } : null
}

/** 会话中途可能换过文件夹，相对路径从当前文件夹一层层往上找。 */
const basesOf = (cwd: string) => {
  const out: string[] = []
  for (let d = cwd; d !== '' && out.length < 6; d = d.slice(0, d.lastIndexOf('/'))) out.push(d)
  return out
}

const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[a-z]+$/i, '')

export const findLinks = (answer: string, written: readonly string[], cwd: string): CardLink[] => {
  const found: CardLink[] = []
  const add = (l: CardLink | null) => {
    if (l !== null && !found.some(f => f.target === l.target)) found.push(l)
  }
  for (const m of answer.matchAll(/\[([^\]]+)\]\((<[^>]+>|[^)\s]+)\)/g)) add(linkOf(m[2] ?? '', m[1] ?? '', cwd))
  for (const m of answer.matchAll(/https?:\/\/[^\s)>\]"'，。；、）]+/g)) add(linkOf(m[0], m[0], cwd))
  for (const p of written) add(linkOf(p, baseName(p), cwd))
  return found.slice(0, 12)
}

/** 主会话自己给的凭据：路径或网址，没起名字就用文件名。 */
export const proofOf = (raw: string, label: string, cwd: string): CardLink | null => {
  const link = linkOf(raw, label, cwd)
  if (link === null || label !== '') return link
  return { ...link, label: link.target.startsWith('/') ? baseName(link.target) : link.target }
}

/** 这一轮从哪一行开始：本人最近一次亲口说话的那一行，没有就是 -1。 */
const startOf = (rows: readonly SessionMessage[]) => {
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]
    if (r?.role === 'user' && (r.toolResults?.length ?? 0) === 0 && spoken(r.text) !== '') return i
  }
  return -1
}

/** 本人这一轮说的话。 */
export const requestOf = (rows: readonly SessionMessage[]) => spoken(rows[startOf(rows)]?.text ?? '')

/** 从会话记录里取出这一轮：本人说了什么，AI 做了什么，最后怎么回复。 */
export const gather = (rows: readonly SessionMessage[], cwd: string): Material | null => {
  const start = startOf(rows)
  if (start < 0) return null
  const turn = rows.slice(start)
  const answer = [...turn].reverse().find(r => r.role === 'assistant' && r.text.trim() !== '')?.text ?? ''
  if (answer === '') return null

  const uses = turn.flatMap(r => r.toolUses)
  const written = uses
    .filter(u => u.tool === 'Write' || u.tool === 'Edit')
    .map(u => String(u.input['file_path'] ?? ''))
    .filter(p => p !== '')
  const steps = uses.map(u => {
    const what = String(u.input['description'] ?? u.input['file_path'] ?? u.input['query'] ?? '')
    const said = cut((u.text ?? '').replace(/\s+/g, ' '), 260)
    return `${u.tool} ${cut(what, 160)}${u.isError ? '（出错）' : ''} → ${said}`
  })
  const earlier = rows
    .slice(0, start)
    .filter(r => r.role === 'user' && (r.toolResults?.length ?? 0) === 0)
    .map(r => spoken(r.text))
    .filter(t => t !== '')
    .slice(-5)
    .map(t => cut(t, 500))
  const notes = turn.filter(r => r.role === 'assistant' && r.text !== answer && r.text.trim() !== '').map(r => cut(r.text, 300))

  const text = [
    '【本人以前说过的话，从早到晚】',
    ...earlier,
    '【本人这一次说的话】',
    cut(spoken(rows[start]?.text ?? ''), 4000),
    '【AI 中间做的事】',
    ...steps.slice(-60),
    '【AI 中间说的话】',
    ...notes.slice(-15),
    '【AI 最后的回复，本人已经看到】',
    cut(answer, 10000),
  ].join('\n')
  // 后台通知也会开新的一轮，数动作时只数最近这一轮的
  let from = rows.length - 1
  while (from > start && !(rows[from]?.role === 'user' && (rows[from]?.toolResults?.length ?? 0) === 0)) from--
  const tools = rows.slice(from).flatMap(r => r.toolUses).length
  const candidates: CardLink[] = []
  for (const base of basesOf(cwd)) {
    for (const l of findLinks(answer, written, base)) if (!candidates.some(c => c.target === l.target)) candidates.push(l)
  }
  return { request: spoken(rows[start]?.text ?? ''), text, answer, tools, candidates }
}

/** 这一轮里主会话已经自己记过一次了（记上了，或者明确说了不记）。插件中途重新加载、会话重新打开以后，靠它知道不用再去后台补写。 */
export const hasTold = (rows: readonly SessionMessage[], tool: string) => {
  // 后台通知也会开新的一轮，所以从最近一条不是工具结果的来话数起
  const from = rows.findLastIndex(r => r.role === 'user' && (r.toolResults?.length ?? 0) === 0)
  return rows.slice(Math.max(0, from)).some(r => r.toolUses.some(u => u.tool === tool && u.isError !== true))
}

/** 整个会话说过、做过的字，核对汇报里的数字用。 */
export const wholeText = (rows: readonly SessionMessage[]) =>
  rows.map(r => [r.text, ...r.toolUses.map(u => `${JSON.stringify(u.input)} ${u.text ?? ''}`), JSON.stringify(r.toolResults ?? [])].join('\n')).join('\n')

/** 一段话里的数字，千位逗号去掉再比。英文的 3 times faster 是倍数，单说 3 times 是三次。 */
const numbersIn = (text: string) =>
  [...text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').matchAll(wx(/(\d+(?:\.\d+)?)(\s*[%％倍])?/g, /(\d+(?:\.\d+)?)(\s*[%％倍]|\s*percent\b|x\b|\s*times\b(?=\s+(?:as|more|less|fewer|faster|slower|larger|bigger|smaller|higher|lower|longer|shorter|cheaper|better|the)\b))?/gi))].map(m => ({ n: m[1] ?? '', isRate: m[2] !== undefined }))

/** 写出来的数字，材料里必须有。十以内的整数多半是数出来的个数，不查；百分比和倍数照查。 */
export const strayNumbers = (lines: readonly Pick<CardLine, 'text'>[], material: string) => {
  const has = new Set(numbersIn(material).map(x => x.n))
  const said = lines.flatMap(l => numbersIn(l.text)).filter(x => x.isRate || x.n.includes('.') || Number(x.n) > 10)
  return [...new Set(said.map(x => x.n))].filter(n => !has.has(n))
}

const ENDED = /[^。！？!?；;\n]*(?:[。！？!?；;]+[*_”’」』）)]*|$)/g
/** 英文的句号：后面是空格或者到头了才算，小数点、文件名里的点、e.g. 和 Nov. 22 这样的缩写都不算。 */
const DOT = String.raw`(?<!\b(?:e\.g|i\.e|[ap]\.m|[A-Z]\.[A-Z]|vs|etc|approx|Inc|Mr|Mrs|Ms|Dr|St|(?:No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)(?=\. \d)))\.(?=[*_”’"')\]]*(?:\s|$))`
const ENDED_EN = new RegExp(String.raw`(?:(?!${DOT})[^。！？!?；;\n])*(?:(?:[。！？!?；;]|${DOT})+[*_”’」』）)"'\]]*[ \t]*|$)`, 'g')
/** 把一段话拆成一句句，标点跟着前一句。小数点、文件名里的点不算句号。 */
const sentencesOf = (text: string) => text.match(wx(ENDED, ENDED_EN))?.filter(x => x !== '') ?? []
/** 一段话的第一句，不带句末的标点：没有标题时拿它当标题。 */
export const headOf = (text: string) => wx(text.split(/[。！？!?]/)[0] ?? '', (sentencesOf(text)[0] ?? '').replace(/[。.！？!?；;*_\s]+$/, '')).replace(/\*\*/g, '')

/** 还没定的话：等谁点头、建议、待定。本地只留定下来的事，这些留在对话里。 */
const PENDING = /等(?:着)?(?:你|本人)(?:来|再)?(?:定|选|看|回|点头|拍板|确认|答复|决定|验|试|$|[，。；])|待(?:你|本人)|(?:你|本人)(?:来|再)定|由(?:你|本人)(?:来)?(?:定|决定|拍板)|(?:你|本人)(?:都|也)?还?(?:没|未)(?:有)?(?:答复|表态|拍板|点头|定)|(?:还没|尚未|还未)(?:有)?(?:定|拍板|答复)|待定|待确认|要(?:你|本人)(?:来|再)?(?:定|选|点头|拍板|确认|答复|决定)|(?:我|agent)\s*(?:的)?(?:还)?(?:建议|推荐|倾向)|(?:^|[，。；：])\s*(?:建议|推荐)/i
/** 等你拍板的那些说法。 */
const VERDICT = String.raw`(?:final )?(?:decision|approval|sign-?off|confirmation|go-ahead|ok|okay|call|pick|choice|verdict|input)\b`
/**
 * 英文里还没定的话。只认说清了是在等你拍板、或者只是提议的那些；“the docs recommend”说的是别处，不算。
 * 讲产品怎么用时，英文到处是 you 和 the user（when you pick a date、waits for your reply、until you approve it），这些是定下来的规则，不能算。
 */
const PENDING_EN = new RegExp(
  [
    String.raw`\b(?:waiting (?:for|on)|awaiting|pending|on hold for) (?:(?:your|(?:the )?user(?:['’]s)?) (?:${VERDICT}|answer\b)|(?:you|the user)(?= to (?:decide|choose|pick|confirm|approve|review|answer|sign off)\b|\s*(?:[.,;]|$)))`,
    String.raw`\b(?:needs?|awaits?|awaiting|pending|waiting (?:for|on)) (?:a |the |your )?(?:final )?decision\b`,
    String.raw`\b(?:needs?|requires?|awaits?|waits? (?:for|on)) your ${VERDICT}|\bstill (?:needs?|requires?) the user['’]s ${VERDICT}`,
    String.raw`\b(?:(?:is|are|left|open|ready|waiting) for|up to) (?:you|the user) to (?:decide|choose|pick|confirm|approve|review|answer|sign off)\b`,
    String.raw`\b(?:you (?:still )?(?:need|have)|the user still (?:needs|has)) to (?:decide|approve|sign off)\b|\b(?:you still (?:need|have)|the user still (?:needs|has)) to (?:choose|pick|confirm|answer)\b`,
    String.raw`\b(?:is|it['’]s|remains|still) up to (?:you|the user)\b(?! whether)|\byour call\b(?! to\b)`,
    String.raw`\b(?:once|until|after|when) you (?:decide|give the go-ahead)\b|\b(?:I|we)(?:['’]ll| will| can)\b[^,;]*\b(?:once|until|after|if|when) you (?:confirm|approve|choose|pick|sign off)\b`,
    String.raw`(?<!\b(?:if|when) )\b(?:you (?:haven['’]t|have not|have yet to)|the user (?:hasn['’]t|has not|has yet to)) (?:yet )?(?:decided?|answer(?:ed)?(?= yet|\s*(?:[.,;]|$))|confirm(?:ed)?|approved?|chosen?|choose|pick(?:ed)?|sign(?:ed)? off)(?!\w)`,
    String.raw`\b(?:TBD|TBC|undecided|to be (?:decided|determined|confirmed))\b`,
    String.raw`\b(?:not|hasn['’]t been|isn['’]t|aren['’]t|yet to be) (?:yet )?(?:been )?(?:decided|settled|agreed)\b`,
    String.raw`\b(?:I|we) (?:would |strongly )?(?:recommend|suggest|propose|lean toward)\b|\bI['’]d (?:recommend|suggest|go with|lean)\b|\bmy (?:recommendation|suggestion|proposal) (?:is|would be)\b`,
    String.raw`^\W*(?:recommend(?:ed|ation)?|suggest(?:ed|ion)?|propos(?:ed|al))\s*:|^\W*please (?:confirm|approve|decide|choose|pick|review)\b|\blet me know\b`,
  ].join('|'),
  'i',
)

/** 说的就是“没定的不写”这条规矩，不算没定。 */
const ABOUT_PENDING = /不(?:写|记|留|放|进|存|再)|去掉|只留在/
const ABOUT_PENDING_EN = /\b(?:left out|leaves? out|never (?:recorded|saved|written)|(?:not|isn['’]t|aren['’]t) (?:recorded|saved|written|kept)|stays? in the (?:chat|conversation))\b/i
/** 划掉的是以前的说法，里面写着“还没定”也不算。 */
const isPending = (sentence: string) => {
  const said = sentence.replace(/~~.+?~~/g, '')
  return (PENDING.test(said) && !ABOUT_PENDING.test(said)) || wx(false, PENDING_EN.test(said) && !ABOUT_PENDING_EN.test(said))
}

/** 去掉还没定的那几句。一段开头那句就是没定的，整段都去掉，免得剩下半截没头没尾的解释。返回留下的字和去掉的句子。 */
export const settled = (text: string) => {
  const dropped: string[] = []
  const kept = text.split('\n').flatMap(line => {
    if (/^\s*#/.test(line) || !sentencesOf(line).some(isPending)) return [line]
    const all = sentencesOf(line)
    if (isPending(all[0] ?? '')) {
      dropped.push(line.trim())
      return []
    }
    dropped.push(...all.filter(isPending).map(x => x.trim()))
    return [all.filter(x => !isPending(x)).join('').trimEnd()]
  })
  return { text: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), dropped }
}

/** 标题里还没定的那半句去掉，只留定下来的。 */
export const settledTitle = (title: string) =>
  title
    .split(/(?<=[，,；;])/)
    .filter(x => !isPending(x))
    .join('')
    .replace(/[，,；;\s]+$/, '')

/** 去掉带着某些数字的句子：改过一遍还对不上，就宁可不说。 */
export const withoutNumbers = (text: string, stray: readonly string[]) =>
  text
    .split('\n')
    .map(line => (/^\s*#/.test(line) ? line : sentencesOf(line).filter(x => !numbersIn(x).some(y => stray.includes(y.n))).join('').trimEnd()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

/** 本人说这一轮别记。只认说的是“记这段对话”的话：单说一句“别记”，或者说清是这轮、这段、本地记录。“这个接口不要记录请求日志”说的是代码，不算。 */
const THIS = '(?:这(?:一)?(?:轮|次|段|条|个|些|句|里|件事)?|刚才(?:这|那)?(?:段|些|句)?|本轮|上面(?:这|那)?(?:段|些)?)(?:的)?(?:对话|内容|话|事|讨论|聊天)?'
const NOT = '(?:先|就|也|都|千万|请|麻烦)*(?:不要|不用|不必|不|别|勿)(?:再|给我|帮我|往)*'
const NOT_EN = "(?:do not|don['’]t|no need to)"
const TURN_EN = '(?:\\s+(?:turn|round|chat|conversation|session|one|part))?'
const NOTES_EN = '(?:welltold|(?:my|the)\\s+(?:notes?|journal|record|log))'
const OFF_RECORD = [
  new RegExp(`^(?:${THIS})?(?:你)?${NOT}(?:记|记录|记下|记下来|留痕)(?:${THIS})?(?:了|啊|哈)?$`),
  new RegExp(`^${THIS}(?:你)?${NOT}(?:存|存档|存下来|保存|留存|落盘|(?:记|存|写)(?:到|进|入).{1,8})(?:了|啊|哈)?$`),
  new RegExp(`^${NOT}(?:把|将)?${THIS}(?:给我|也|都)?(?:记|存|写|保存|留)(?:录|下来|下|到.{1,8}|进.{1,8}|入.{1,8}|档)?(?:了|啊|哈)?$`),
  new RegExp(`${NOT}.{0,6}(?:记|存|写)(?:录)?(?:到|进|入)(?:去)?\\s*(?:welltold|本地记录|进展|速记|日[报记]|知识库)`, 'i'),
  new RegExp(`^(?:please\\s+)?${NOT_EN}\\s+(?:save|record|log)(?:\\s+(?:this|that|it))?${TURN_EN}(?:\\s+(?:down|locally|anywhere|please|(?:to|in)\\s+${NOTES_EN}))*$`, 'i'),
  // write、note 平时说的多半是代码和文档，要说清是写下来、或者写到哪儿才算
  new RegExp(`^(?:please\\s+)?${NOT_EN}\\s+(?:write|note|put)\\s+(?:this|that|it)${TURN_EN}\\s+(?:down|(?:to|in|into)\\s+${NOTES_EN})(?:\\s+please)?$`, 'i'),
  new RegExp(`^(?:please\\s+)?(?:leave|keep)\\s+(?:this|that|it)${TURN_EN}\\s+(?:out of|off)\\s+${NOTES_EN}(?:\\s+please)?$`, 'i'),
  /\boff the record\b/i,
]
/** 夹在别的话里的一句 don't log this，说的多半是代码；整条就这一句才算。 */
const BARE_LOG = new RegExp(`^${NOT_EN}\\s+log(?:\\s+(?:this|that|it))?$`, 'i')
export const isOffRecord = (request: string) => {
  const said = request
    .split(/[。！？!?；;，,、\n]|\.\s|\.$/)
    .map(x => x.trim())
    .filter(x => x !== '')
  return said.some(x => OFF_RECORD.some(r => r.test(x)) && (said.length === 1 || !BARE_LOG.test(x)))
}

/** 一眼就认得出的密钥写法。 */
const KEYS = [
  /-----BEGIN [\w ]*PRIVATE KEY/g,
  /\bsk-[\w-]{14,}/g,
  /\b(?:sk|rk|pk)_(?:live|test)_\w{10,}/g,
  /\bgh[pousr]_\w{16,}/g,
  /\bgithub_pat_\w{20,}/g,
  /\bglpat-[\w-]{16,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bxox[abeoprs]-[\w-]{10,}/g,
  /\bAIza[\w-]{30,}/g,
  /\bya29\.[\w-]{20,}/g,
  /\bnpm_\w{30,}/g,
  /\bhf_\w{20,}/g,
  /\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/g,
  /\bbearer\s+[\w.+/=-]{16,}/gi,
  /https?:\/\/[^\s/:@]+:[^\s/@]+@/gi,
]
/** 写着“密码是……”“token=……”的地方，后面那个值像不像真的。 */
const LABELLED = /(密码|口令|密钥|password|passwd|secret|api[_-]?key|access[_-]?key|(?<![a-z])token|authorization|cookie)["'”]?\s*(?:[:=：]|是|为|改成|换成)\s*["'“]?([^\s,，"'“”。；;)）]{4,})/gi
/** 英文里连着说的：the password is …、token was changed to …。 */
const LABELLED_EN = /(password|passwd|secret|api[ _-]?key|access[ _-]?key|(?<![a-z])token|cookie)["'”]?\s+(?:(?:(?:is|was) )?(?:now )?(?:set|changed) to|is now|is|was)\s+["'“]?([^\s,，"'“”。；;)）]{4,})/gi
const looksSecret = (label: string, value: string) => {
  const isPassword = /密码|口令|passw/i.test(label)
  // 代码里的类型、变量和占位，还有中文说明，都不是值
  if (/^(?:string|str|text|number|int|boolean|bool|null|none|undefined|true|false|any|unknown|required|optional|varchar|char|bytes?|hash\w*)\b/i.test(value)) return false
  if (/^(?:[$<*%]|process\.|os\.|env\.|import\.|config\.|settings\.)/i.test(value) || /[(){}[\]\u4e00-\u9fff]/.test(value)) return false
  // max_token: 4096 这样的纯数字，只有写明是密码才算
  if (isPassword || /^\d+$/.test(value)) return isPassword
  return (value.length >= 8 && /\d/.test(value) && /[a-z]/i.test(value)) || value.length >= 24
}

/** 一段字里疑似密码、密钥的值。 */
export const secretsIn = (text: string) => [
  ...KEYS.flatMap(k => text.match(k) ?? []),
  ...[...text.matchAll(LABELLED)].filter(m => looksSecret(m[1] ?? '', m[2] ?? '')).map(m => m[2] ?? ''),
  // “the password is wrong”说的不是密码本身：要有数字或符号才像
  ...wx([], [...text.matchAll(LABELLED_EN)]).map(m => [m[1] ?? '', (m[2] ?? '').replace(/[.!?]+$/, '')] as const).filter(([label, value]) => /\d|[^A-Za-z.'’-]/.test(value) && looksSecret(label, value)).map(([, value]) => value),
]

/** 要存的这段字里有没有密码、密钥：自己看着像的算，对话里出现过的那些值原样抄进来也算。 */
export const leaks = (text: string, said = '') => secretsIn(text).length > 0 || secretsIn(said).some(x => x.length >= 6 && /\d/.test(x) && text.includes(x))

const hrefOf = (l: CardLink) => (l.target.startsWith('/') ? `file://${encodeURI(l.target)}` : l.target)

/** 这个插件装在哪种 agent 工具里：记录里写的来源。别的工具（Codex 等）各写各的名字，同一份本地记录里混着放。 */
export const HARNESS = 'Claude'

/** 一段正文写进文件前收拾干净：并成一行，去掉会被读成小标题、注释的记号。不然读回来时一条会拆成两条。 */
export const plain = (text: string) =>
  text
    .replace(/<!--|-->/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/^\s*#{1,6}\s+/, '')
    .trim()

const HAN = /[\u4e00-\u9fff]/
/** 这段字照英文断句：英文库里写的；中文库里，只有从英文库搬来的那种，一个汉字都没有、用英文句号收尾。 */
const isEnglish = (text: string) => !text.includes('。') && wx(!HAN.test(text) && /\.\s*$/.test(text), true)

/** 一步里的半句话：并成一行，去掉会和写法混起来的记号，句号只用来隔开后面的理由。 */
const half = (text: unknown, isEn = wx(false, true)) =>
  plain(String(text ?? ''))
    .replace(/~~|→|\*\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(isEn ? /[。；;，,.\s]+$/ : /[。；;，,\s]+$/, '')

/** 一步写成一行：推翻了以前定的，旧的划掉，箭头后面是新的；句号后面是为什么。速记、周记、事项页都这样写。 */
export const stepText = (step: Omit<Step, 'day'>) => wx(stepZh(step), `${step.was === '' ? '' : `~~${step.was}~~ → `}${step.now}.${step.why === '' ? '' : ` ${step.why}.`}`)
const stepZh = (step: Omit<Step, 'day'>) => `${step.was === '' ? '' : `~~${step.was}~~ → `}${step.now}。${step.why === '' ? '' : `${step.why}。`}`
const STOP_EN = new RegExp(DOT)
/** 把那一行读回来；读不出现在定的是什么，就不算一步。 */
export const parseStep = (text: string, day: string): Step | null => {
  const [, was = '', rest = ''] = /^(?:~~(.+?)~~\s*(?:→|->|⟶)\s*)?([\s\S]*)$/.exec(text.replace(/\*\*/g, '').trim()) ?? []
  const isEn = isEnglish(rest)
  const end = isEn ? rest.search(STOP_EN) : rest.indexOf('。')
  const now = half(end < 0 ? rest : rest.slice(0, end), isEn)
  return now === '' ? null : { day, was: half(was, isEn), now, why: end < 0 ? '' : half(rest.slice(end + 1), isEn) }
}
/** 一个列表里的几步，每行开头是日期：“- 2026-01-05 ~~旧~~ → 新。为什么。” */
export const stepsIn = (text: string): Step[] =>
  [...text.matchAll(/^[-*] \**(\d{4}-\d{2}-\d{2})\**[：:，,\s]+(.+)$/gm)].flatMap(m => {
    const step = parseStep(m[2] ?? '', m[1] ?? '')
    return step === null ? [] : [step]
  })
/** 该是一串的东西。会话开着时插件换了新版，AI 手里还是旧的说明，新加的那一格会写成一段文字送来，照样读出来。 */
const listed = (given: unknown): any[] => {
  if (Array.isArray(given)) return given
  if (typeof given !== 'string') return []
  try {
    const read: unknown = JSON.parse(given)
    return Array.isArray(read) ? read : []
  } catch {
    return []
  }
}

/** AI 说这一轮推翻了以前定的哪几处：理干净，说不出原来是什么、或者前后一样的不算，最多三处。 */
export const cleanChanged = (given: unknown, day: string): Step[] => {
  // 里面的句号换掉，读回来时才不会从半截断开；英文的理由写在句号后面，是另起的一句，开头大写
  const one = (x: unknown) => wx(half(x).replace(/。/g, '，'), half(x).replace(new RegExp(DOT, 'g'), ';'))
  return listed(given)
    .map(x => ({ day, was: one(x?.from), now: one(x?.to), why: wx(half(x?.why), half(x?.why).replace(/^[a-z]/, c => c.toUpperCase())) }))
    .filter(x => x.was !== '' && x.now !== '' && squash(x.was) !== squash(x.now))
    .slice(0, 3)
}
const CHANGED = /^(?:改主意：|Changed: )/
const changedText = (step: Step) => `${wx('改主意：', 'Changed: ')}${stepText(step)}`

/** 正事谈了、还没定下什么的，当天只留一句“谈到哪了”，写在这个记号后面。 */
const TALK = /^(?:谈到哪了：|So far: )/
/** 一段正文。正文自己以“谈到哪了：”、英文的 Changed: 这样的字开头，读回来会被当成那几行，冒号换掉。 */
const paragraph = (text: string) => wx(plain(text).replace(/^谈到哪了：/, '谈到哪了，'), plain(text).replace(/^(Changed|Topic|Mentions|So far): /, '$1 – '))

/** 本地记录里的一段，结尾带编号，改正时靠它找回这一段。 */
export const recordOf = (card: Pick<Card, 'id' | 'title' | 'time' | 'lines' | 'matter' | 'item' | 'names' | 'changed' | 'call' | 'folder' | 'isTalk' | 'late'>, session: string, fixed = '', source = HARNESS) => {
  return [
    `## ${card.time} ${plain(card.title)}`,
    ...(card.matter === undefined || card.matter === '' ? [] : [`${wx('事项：', 'Topic: ')}${card.matter}${card.item === undefined || card.item === '' ? '' : ` / ${card.item}`}`]),
    ...(card.names === undefined || card.names.length === 0 ? [] : [`${wx('涉及：', 'Mentions: ')}${card.names.map(n => (n.what === '' ? n.name : wx(`${n.name}（${n.what}）`, `${n.name} (${n.what})`))).join(wx('；', '; '))}`]),
    ...card.lines.map((l, i) => (card.isTalk === true && i === 0 ? `${wx('谈到哪了：', 'So far: ')}${plain(l.text)}` : l.link === null ? paragraph(l.text) : `${paragraph(l.text)}${wx('（', ' (')}[${plain(l.link.label).replace(/[[\]]/g, '')}](<${hrefOf(l.link)}>)${wx('）', ')')}`)),
    ...(card.changed ?? []).map(changedText),
    ...(card.late === undefined ? [] : [lateNote(card.late)]),
    ...(fixed === '' ? [] : [fixed]),
    `<!-- welltold ${card.id} · ${source === '' ? HARNESS : source} ${wx('会话', 'session')} ${session}${card.call === undefined || card.call === '' ? '' : ` · ${wx('调用', 'call')} ${card.call}`}${card.folder === undefined || card.folder === '' ? '' : ` · ${wx('文件夹', 'folder')} ${encodeURI(card.folder)}`} -->`,
  ].join('\n\n')
}

/** 把文件里这一段换成新写的，找不到就原样返回。 */
export const replaceRecord = (file: string, id: string, fresh: string) => {
  const mark = file.indexOf(`<!-- welltold ${id} `)
  if (mark < 0) return file
  const start = file.lastIndexOf('\n## ', mark)
  const end = file.indexOf('-->', mark)
  if (start < 0 || end < 0) return file
  return file.slice(0, start + 1) + fresh + file.slice(end + 3)
}

/** 说的是不是同一件事：大事项一样，子项也一样；有一边没分子项的，也算。 */
type Filed = { matter?: string; item?: string }
export const sameThing = (a: Filed, b: Filed) => (a.matter ?? '') === (b.matter ?? '') && ((a.item ?? '') === (b.item ?? '') || (a.item ?? '') === '' || (b.item ?? '') === '')
/** 当天这件事以前留的那句“谈到哪了”去掉：又谈了，或者定下来了，就换成新的。 */
export const dropTalks = (file: string, day: string, about: Filed) => {
  const old = parseDay(file, '', day).filter(x => x.isTalk === true && sameThing(x, about))
  return old.length === 0 ? file : `${old.reduce((f, x) => replaceRecord(f, x.id, ''), file).replace(/\n{3,}/g, '\n\n').trimEnd()}\n`
}
/** 当天这件事是不是已经有定下来的了：有就不用再留“谈到哪了”。 */
export const isSettledIn = (file: string, day: string, about: Filed) => parseDay(file, '', day).some(x => x.isTalk !== true && sameThing(x, about))

/** AI 写的那句“谈到哪了”理干净：去掉它自己带的记号；写得太长，只留开头几句。 */
export const cleanTalk = (given: unknown) => {
  const [first = '', ...rest] = sentencesOf(plain(typeof given === 'string' ? given : '').replace(TALK, ''))
  let said = first
  for (const x of rest) {
    if (said.length + x.length > wx(160, 400)) break
    said += x
  }
  return said.trim()
}
/** 那句话开头的半句，当标题用。 */
export const talkTitle = (said: string) => {
  const head = headOf(said).split(wx(/[，,；：]/, /[,;:] /))[0]?.trim() ?? ''
  return head.length > wx(30, 90) ? `${head.slice(0, wx(30, 90))}…` : head
}
/** 一件大事最近谈到哪了：后来已经定下来的不算。entries 是定下来的，两样都从早到晚。 */
export const talkOf = (matter: string, talks: readonly Entry[], entries: readonly Entry[]) =>
  talks.filter(x => x.matter === matter && !entries.some(e => sameThing(e, x) && madeAt(e) >= madeAt(x))).at(-1)
const madeAt = (x: Entry) => `${x.day} ${x.time.padStart(5, '0')}`
/** 定下来的和谈过没定的并在一起，从早到晚。 */
export const withTalks = (entries: readonly Entry[], talks: readonly Entry[]) => (talks.length === 0 ? entries : [...entries, ...talks].sort((a, b) => (madeAt(a) < madeAt(b) ? -1 : madeAt(a) > madeAt(b) ? 1 : 0)))
const talkText = (x: Entry) => x.lines.map(l => l.text).join(' ')
/** 事项页、总目录和开工时的目录里，接在“当前进展”后面的那一句。 */
export const talkLine = (x: Entry) => wx(`最近谈到（${x.day}，还没定）：${talkText(x)}`, `Latest discussion (${x.day}, not settled): ${talkText(x)}`)
export const TALK_LINE = /^(?:最近谈到（|Latest discussion \().*\n*/m

const FIXED = /^(?:第 \d+ 句在 )?(?:(\d{4}-\d{2}-\d{2}) )?(\d{1,2}:\d{2}) (?:按你说的(?:改过，原来写的是|改了第 \d+ 句，原文)：|corrected at your request, paragraph \d+\. It used to say: )/
/** 改正过的那条，末尾那一行。when 是什么时候改的，n 是第几段，old 是原来的话。 */
export const fixedNote = (when: string, n: number, old: string) => wx(`${when} 按你说的改了第 ${n} 句，原文：${old}`, `${when} corrected at your request, paragraph ${n}. It used to say: ${old}`)
/** 后来从对话记录里补的那条，末尾注明是哪天补的。 */
const lateNote = (day: string) => wx(`后补：${day} 从对话记录里补的。`, `Added later: ${day}, from past conversations.`)
const LATE = /^(?:后补：(\d{4}-\d{2}-\d{2}) 从对话记录里补的。|Added later: (\d{4}-\d{2}-\d{2}), from past conversations\.)$/
/** 一天的速记文件，第一行的标题。 */
export const dayHead = (day: string) => wx(`# ${day} 的速记`, `# Notes, ${day}`)
/** “事项：”那一行里，大事项和子项中间隔着一个两边带空格的斜杠。 */
const LEVEL = /\s+[/／]\s+/

const decoded = (path: string) => {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

/** 把一天的本地记录读回成一条条：时间、标题、属于哪件事、几段话和凭据、改正说明、写下它的会话。 */
export const parseDay = (file: string, cwd: string, day: string): Entry[] => {
  const heads = [...file.matchAll(/^## (\d{1,2}:\d{2}) (.+)$/gm)]
  return heads.map((head, i) => {
    const body = file.slice(head.index + head[0].length, heads[i + 1]?.index ?? file.length)
    const mark = /<!-- welltold (\S+) · (\S+) (?:会话|session) (\S+?)(?: · (?:调用|call) (\S+))?(?: · (?:文件夹|folder) (\S+))? -->/.exec(body)
    const paragraphs = (mark === null ? body : body.slice(0, mark.index))
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(p => p !== '')
    const filed = /^(?:事项：|Topic: )(.+)$/.exec(paragraphs[0] ?? '')?.[1]?.trim() ?? ''
    if (filed !== '') paragraphs.shift()
    const [matter = '', ...under] = filed.split(LEVEL)
    const item = under.join(' / ').trim()
    const about = /^(?:涉及：|Mentions: )(.+)$/.exec(paragraphs[0] ?? '')?.[1] ?? ''
    if (about !== '') paragraphs.shift()
    const names = about.split(/[；;]/).flatMap(x => {
      const [, name = '', what = ''] = /^([^（）()]+)(?:[（(]([^（）()]*)[）)])?$/.exec(x.trim()) ?? []
      return name === '' ? [] : [{ name: name.trim(), what: what.trim() }]
    })
    const note = paragraphs.length > 1 && FIXED.test(paragraphs.at(-1) ?? '') ? (paragraphs.pop() ?? '') : ''
    const added = LATE.exec(paragraphs.at(-1) ?? '')
    if (added !== null) paragraphs.pop()
    const late = added?.[1] ?? added?.[2]
    const changed = paragraphs.filter(p => CHANGED.test(p)).flatMap(p => parseStep(p.replace(CHANGED, ''), day) ?? [])
    const isTalk = TALK.test(paragraphs[0] ?? '')
    const lines = paragraphs.filter(p => !CHANGED.test(p)).map((p, j) => {
      if (isTalk && j === 0) return { text: p.replace(TALK, ''), link: null }
      const linked = /^([\s\S]*)(?:（| \()\[([^\]]+)\]\(<([^>]+)>\)[）)]$/.exec(p)
      return linked === null ? { text: p, link: null } : { text: linked[1] ?? '', link: linkOf(linked[3] ?? '', linked[2] ?? '', cwd) }
    })
    const time = head[1] ?? ''
    return { id: mark?.[1] ?? `${day.replaceAll('-', '')}${time.replace(':', '')}-x${i}`, day, time, title: (head[2] ?? '').trim(), matter: matter.trim(), item, names, lines, changed, note, source: mark?.[2] ?? '', session: mark?.[3] ?? '', call: mark?.[4] ?? '', folder: decoded(mark?.[5] ?? ''), ...(isTalk ? { isTalk } : {}), ...(late === undefined ? {} : { late }) }
  })
}

const unsorted = () => wx('未归类', 'Unsorted')
/** 侧边栏里一件事的叫法：没归类的进展算在“未归类”下面。 */
export const nameOf = (matter: string) => (matter === '' ? unsorted() : matter)
export const isUnsorted = (name: string) => name === unsorted()

/** 两个名字只差大小写或空格，就算同一个。 */
export const sameName = (a: string, b: string) => squash(a).toLowerCase() === squash(b).toLowerCase()

/** 名字最多这么宽：一个汉字算两格，一个字母算一格。放不下时在词的边上断，不把一个词切成两半。 */
const NAME_WIDTH = 48
const fitName = (name: string) => {
  let width = 0
  let end = 0
  for (const ch of name) {
    width += (ch.codePointAt(0) ?? 0) > 0x2e7f ? 2 : 1
    if (width > NAME_WIDTH) {
      const head = name.slice(0, end)
      const space = /[\w-]$/.test(head) && /^[\w-]/.test(name.slice(end)) ? head.lastIndexOf(' ') : -1
      return (space > 0 ? head.slice(0, space) : head).trim()
    }
    end += ch.length
  }
  return name
}

/** 把 AI 填的名字理干净；和已有的只差大小写或空格，就用已有的写法，免得同一件事分成两件。 */
export const matchName = (raw: string, known: readonly string[]) => {
  const full = raw
    .replace(/<!--|-->/g, '')
    .replace(/^#+\s*/, '')
    .replace(/\s*[/／]\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
  const clean = fitName(full)
  // 本人自己在模板里起的长名字，照抄回来要对得上，不能先截短了再比
  return known.findLast(k => k !== '' && sameName(k, clean)) ?? known.findLast(k => k !== '' && sameName(k, full)) ?? clean
}

/** 把 AI 填的名字理干净：一条最多五个，写法和已有的对上，不重复；大事项和子项自己的名字不算。 */
export const cleanNames = (given: unknown, known: readonly string[], skip: readonly string[] = []): Name[] => {
  const out: Name[] = []
  for (const x of listed(given)) {
    const one = (v: unknown) => plain(String(v ?? '')).replace(/[（）()；;[\]<>|#]+/g, ' ').replace(/\s+/g, ' ').trim()
    const name = matchName(one(x?.name), known)
    if (name === '' || out.length >= 5 || [...skip, ...out.map(n => n.name)].some(k => sameName(k, name))) continue
    out.push({ name, what: one(x?.what).replace(/[。，,.\s]+$/, '').slice(0, wx(40, 80)) })
  }
  return out
}

/** AI 把“大事项 / 子项”一起填进了大事项那一格：拆开。 */
export const splitFiled = (matter: string, item: string): [string, string] => {
  if (item.trim() !== '') return [matter, item]
  const [first = '', ...under] = matter.trim().split(LEVEL)
  return [first, under.join('/')]
}

/** 按名称排：数字按大小，汉字按拼音，和本人用哪种系统语言无关。 */
const COLLATOR = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })
const byName = (a: string, b: string) => COLLATOR.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0)

/** 事项的先后是固定的：本人手动排过的照他排的，没排过的按名称接在后面。有没有新进展都不会换位置。 */
const byPlace = (order: readonly string[]) => (a: string, b: string) => {
  const [i, j] = [order.indexOf(a), order.indexOf(b)]
  return i >= 0 && j >= 0 ? i - j : i >= 0 ? -1 : j >= 0 ? 1 : byName(a, b)
}

/** 读本人手动排的先后；文件没有、坏了或者格式不对，就当没排过。 */
export const parseOrder = (file: string): Order => {
  const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  try {
    return { matters: names((JSON.parse(file) as { matters?: unknown }).matters) }
  } catch {
    return { matters: [] }
  }
}

/** 把一个名字挪到第几位。names 是现在的先后，挪完整个存下来，以后就照它排。 */
export const moveTo = (names: readonly string[], name: string, to: number) => {
  const rest = names.filter(n => n !== name)
  return [...rest.slice(0, Math.max(0, to)), name, ...rest.slice(Math.max(0, to))]
}

/** 一条记录最后动过的时候：改正过的算改正的那一刻，没改过的就是记下的那一刻。 */
export const touchedAt = (entry: Entry) => {
  const [, day = entry.day, time = ''] = FIXED.exec(entry.note) ?? []
  const fixed = `${day} ${time.padStart(5, '0')}`
  const made = `${entry.day} ${entry.time.padStart(5, '0')}`
  return time !== '' && fixed > made ? fixed : made
}

/** 改正过的记录，说明是什么时候改的；没改过是空的。 */
export const fixedLabel = (entry: Entry) => {
  const [, day = '', time = ''] = FIXED.exec(entry.note) ?? []
  return time === '' ? '' : tx(`${day === '' ? '' : `${shortDay(day)} `}${time} 改过`, `edited ${day === '' ? '' : `${shortDay(day)} `}${time}`)
}

/** 越晚记下的、越晚改过的，排得越靠上。entries 要从早到晚。 */
export const newestFirst = (entries: readonly Entry[]) => [...entries].reverse().sort((a, b) => (touchedAt(a) < touchedAt(b) ? 1 : touchedAt(a) > touchedAt(b) ? -1 : 0))

export type MatterRow = { name: string; count: number; last: Entry }

/** 把进展按事项归到一起，事项的先后是固定的，没归类的垫底。entries 要从早到晚。 */
export const mattersOf = (entries: readonly Entry[], order: readonly string[] = []): MatterRow[] => {
  const rows = new Map<string, MatterRow>()
  for (const entry of entries) {
    const name = nameOf(entry.matter)
    rows.set(name, { name, count: (rows.get(name)?.count ?? 0) + 1, last: entry })
  }
  const place = byPlace(order)
  return [...rows.values()].sort((a, b) => Number(isUnsorted(a.name)) - Number(isUnsorted(b.name)) || place(a.name, b.name))
}

/** 同样归到一起，最近有进展的在前：只在要挑出最近几件的时候用，侧边栏不用它。 */
export const recentMatters = (entries: readonly Entry[]) => {
  const at = (m: MatterRow) => `${m.last.day} ${m.last.time.padStart(5, '0')}`
  return mattersOf(entries).sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0))
}

export type ItemRow = { name: string; count: number; last: Entry }

/** 一件大事里的进展按子项归到一起：最近记过、改过的子项在前；没分子项的没有小标题，放最前面，免得看着像上一个子项里的。entries 要从早到晚。 */
export const itemsOf = (entries: readonly Entry[]): ItemRow[] => {
  const rows = new Map<string, ItemRow>()
  for (const entry of entries) rows.set(entry.item, { name: entry.item, count: (rows.get(entry.item)?.count ?? 0) + 1, last: entry })
  const latest = [...new Set(newestFirst(entries).map(x => x.item))]
  return [...rows.values()].sort((a, b) => Number(b.name === '') - Number(a.name === '') || latest.indexOf(a.name) - latest.indexOf(b.name))
}

/** 日期都写成 YYYY-MM-DD，只做日历上的加减，和时区无关。 */
export const shiftDay = (day: string, by: number) => {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10)
}

/** day 所在的那一周，周一到周日。 */
export const weekOf = (day: string) => {
  const back = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => shiftDay(day, i - back))
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const weekdayAt = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
export const weekdayOf = (day: string) => tx([...'日一二三四五六'], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])[weekdayAt(day)] ?? ''
/** 句子里的星期几。 */
export const weekName = (day: string) => tx('周', '') + weekdayOf(day)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayIn = (pick: typeof tx, day: string) => {
  const [, m = '', d = ''] = day.split('-')
  return pick(`${Number(m)}月${Number(d)}日`, `${MONTHS[Number(m) - 1] ?? ''} ${Number(d)}`)
}
/** 写进文件里的日期，不看界面用哪种语言。 */
const fileDay = (day: string) => dayIn(wx, day)
/** 界面上的日期。 */
export const shortDay = (day: string) => dayIn(tx, day)
/** 同上；和 today 不在同一年的，带上年份。 */
export const dayWithYear = (day: string, today: string) => {
  const year = day.slice(0, 4)
  return year === today.slice(0, 4) ? shortDay(day) : tx(`${year}年${shortDay(day)}`, `${shortDay(day)}, ${year}`)
}

export const dayLabel = (day: string, today: string) => {
  const date = tx(`${shortDay(day)} ${weekName(day)}`, `${weekName(day)}, ${shortDay(day)}`)
  return day === today ? `${tx('今天', 'Today')} · ${date}` : day === shiftDay(today, -1) ? `${tx('昨天', 'Yesterday')} · ${date}` : date
}

export const weekLabel = (days: readonly string[], today: string) => {
  const first = days[0] ?? ''
  const last = days.at(-1) ?? ''
  // 同一个月里，后一个日期不再重复月份
  const isSame = first.slice(0, 7) === last.slice(0, 7)
  const range = tx(`${shortDay(first)} 至 ${isSame ? `${Number(last.slice(8))}日` : shortDay(last)}`, `${shortDay(first)} – ${isSame ? Number(last.slice(8)) : shortDay(last)}`)
  const mine = weekOf(today)[0] ?? ''
  return first === mine ? `${tx('本周', 'This week')} · ${range}` : first === shiftDay(mine, -7) ? `${tx('上周', 'Last week')} · ${range}` : range
}

/** 一天或者一周，都带年份：存成图片以后，过很久也看得出是哪天。 */
export const spanWithYear = (days: readonly string[]) => {
  const [first, last] = [days[0] ?? '', days.at(-1) ?? '']
  if (first === last) return dayWithYear(first, '')
  if (first.slice(0, 4) !== last.slice(0, 4)) return `${dayWithYear(first, '')}${tx(' 至 ', ' – ')}${dayWithYear(last, '')}`
  return tx(`${first.slice(0, 4)}年${weekLabel(days, shiftDay(first, 70))}`, `${weekLabel(days, shiftDay(first, 70))}, ${first.slice(0, 4)}`)
}

/** 从 from 到 to 过了几天。 */
export const daysApart = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** 这一天在哪一年的第几周，写成 2026-W52：周一是第一天，星期四在哪一年就算哪一年的。 */
export const weekId = (day: string) => {
  const year = (weekOf(day)[3] ?? '').slice(0, 4)
  return `${year}-W${String(daysApart(weekOf(`${year}-01-04`)[0] ?? '', weekOf(day)[0] ?? '') / 7 + 1).padStart(2, '0')}`
}

/** 一天记录的指纹：多记一条、改过一句、换了归属都会变，日记靠它知道自己是不是旧了。 */
export const coverOf = (entries: readonly Entry[]) => tag(entries.map(e => [e.id, e.matter, e.item, e.title, ...e.lines.map(l => l.text)].join('|')).join('\n'))

/** 事项页和周记的指纹：除了记录，还算上推翻了以前定的哪几处；写法的规矩改了版本也算旧的。那几处固定照中文的写法算，和写作语言无关。 */
const STORY_EDITION = 'c'
/** 这一页是不是照现在这版写法写的。 */
export const isThisEdition = (covers: string) => covers.startsWith(STORY_EDITION)
export const storyCover = (entries: readonly Entry[], more = '') => `${STORY_EDITION}${tag([coverOf(entries), ...entries.flatMap(e => e.changed.map(stepZh)), more].join('\n'))}`

/** 日记的指纹：除了记录，写法的规矩改了版本也算旧的，会照新规矩重写。 */
const BRIEF_EDITION = '4'
export const briefCover = (entries: readonly Entry[]) => `${BRIEF_EDITION}${coverOf(entries)}`

/** 稍微攒一下再写：新记的满 most 条，或者最早那条等满 minutes 分钟，就写。日记、事项页、周记一样。 */
export const BATCH = { most: 3, minutes: 30 } as const
const minutesOf = (day: string, time: string) => Date.parse(`${day}T${time.padStart(5, '0')}:00Z`) / 60_000
/**
 * 该不该写了。只比记录和写好的那份，不另记“还欠什么”：会话关了、断电了、没写成，下次一比照样知道。
 * had 是写好的那份依据了几条和指纹，at 是现在（2026-12-17 11:30）。有隔天的、攒够了、等久了就写；已经写进去的内容被改过，不等，马上重写。
 */
export const isDue = (entries: readonly Entry[], had: { count: number; covers: string } | undefined, cover: (entries: readonly Entry[]) => string, at: string, { most, minutes }: { most: number; minutes: number } = BATCH) => {
  if (entries.length === 0 || had?.covers === cover(entries)) return false
  if (had !== undefined && (had.count >= entries.length || cover(entries.slice(0, had.count)) !== had.covers)) return true
  const [today = '', time = ''] = at.split(' ')
  const fresh = entries.slice(had?.count ?? 0)
  return fresh.length >= most || fresh.some(x => x.day < today || minutesOf(today, time) - minutesOf(x.day, x.time) >= minutes)
}

/** 给写日记的模型看的材料：一天的记录按大事项、子项排好，每个子项里从早到晚。 */
export const briefMaterial = (entries: readonly Entry[]) =>
  mattersOf(entries)
    .map(m => {
      const mine = entries.filter(e => nameOf(e.matter) === m.name)
      return [
        `${wx('【大事项】', '[Topic] ')}${m.name}`,
        ...itemsOf(mine).map(it =>
          [it.name === '' ? wx('〔没有子项〕', '[No subtopic]') : `${wx('〔子项〕', '[Subtopic] ')}${it.name}`, ...mine.filter(e => e.item === it.name).map(e => [`${e.time} ${e.title}`, ...e.lines.map(l => l.text)].join('\n'))].join('\n\n'),
        ),
      ].join('\n\n')
    })
    .join('\n\n')

/** 把模型写的日记理干净：去掉代码围栏、注释记号和第一件事之前的话，标题只留二级和三级。 */
export const cleanBrief = (raw: string) =>
  raw
    .trim()
    .replace(/^```[a-z]*\n?|\n?```$/g, '')
    .replace(/<!--|-->/g, '')
    .replace(/^# .*$/m, '')
    .replace(/^#{4,6}[ \t]*/gm, '### ')
    .replace(/^(#{2,3})[ \t]*/gm, '$1 ')
    .replace(/^/, '\n')
    .split(/^(?=## )/m)
    .slice(1)
    .join('')
    .trim()

/** 日记里的数字也得是记录里有的；列表开头的序号不算。 */
export const strayInBrief = (text: string, material: string) => strayNumbers([{ text: text.replace(/^\s*\d+[.、)）]\s*/gm, '') }], material)

/** 从 folder 那一层，链到某一天当时记下的进展；给了是哪一条，就直接跳到那一条。标题里的标点换成空格，Obsidian 是这样认的。 */
const dayLink = (up: string, day: string, entry?: Pick<Entry, 'time' | 'title'>) =>
  `${up}${placeOf('notes')}/${day.slice(0, 4)}/${day}.md${entry === undefined ? '' : `#${`${entry.time} ${entry.title}`.replace(/[!"#$%&()*+,.:;<=>?@^`{|}~/[\]\\\r\n]/g, ' ').replace(/\s+/g, ' ').trim()}`}`
const unbracket = (s: string) => s.replace(/[[\]]/g, '')

/** 文件末尾那行注释：是哪一种、什么时候写的、依据了几条、指纹。两种写法都认。 */
const KINDS = { journal: ['日记', 'journal'], page: ['事项页', 'topic page'], weekly: ['周记', 'weekly review'] } as const
export const markOf = (kind: keyof typeof KINDS, when: string, count: number, covers = '') =>
  `<!-- welltold ${wx(`${KINDS[kind][0]} · 写于 ${when} · 依据 ${count} 条`, `${KINDS[kind][1]} · written ${when} · from ${many(count, 'note')}`)}${covers === '' ? '' : ` · ${covers}`} -->`
export const readMark = (kind: keyof typeof KINDS, file: string) => {
  const m = new RegExp(String.raw`<!-- welltold (?:${KINDS[kind].join('|')}) · (?:写于|written) (\S+ \S+) · (?:依据|from) (\d+) (?:条|notes?)(?: · (\S+))? -->`).exec(file)
  return m === null ? null : { index: m.index, at: m[1] ?? '', count: Number(m[2]), covers: m[3] ?? '' }
}

const RELATED = ['相关内容', '相关', 'Related']
const related = () => `## ${wx('相关内容', 'Related')}`
/**
 * 日记文件：标准 Markdown，一天一页。每件大事一节，是 AI 写的；
 * 末尾的“相关内容”由程序列出，链到前一天、当天的每件事、当时一条条记下的原文；最后一行注释记着什么时候写的、依据了几条。
 */
export const briefFile = (day: string, text: string, entries: readonly Entry[], before: string, at: string, covers: string) => {
  const matters = mattersOf(entries.filter(x => x.matter !== '')).map(m => `[${unbracket(m.name)}](<../../${placeOf('topics')}/${pageName(m.name)}>)`)
  return [
    `---\ndate: ${day}\n---`,
    `# ${day}${wx(` 星期${'日一二三四五六'[weekdayAt(day)] ?? ''}`, `, ${WEEKDAYS[weekdayAt(day)] ?? ''}`)}`,
    text.trim(),
    [
      related(),
      '',
      ...(matters.length === 0 ? [] : [`- ${wx('当天事项：', 'Topics: ')}${list(matters)}`]),
      `- ${wx('当天速记：', 'Notes: ')}[${wx(`${entries.length} 条`, many(entries.length, 'note'))}](<${dayLink('../../', day)}>)`,
      ...(before === '' ? [] : [`- ${wx('前一天：', 'Previous day: ')}[${before}](<../${before.slice(0, 4)}/${before}.md>)`]),
    ].join('\n'),
    `${markOf('journal', at, entries.length, covers)}\n`,
  ].join('\n\n')
}

/** 把日记文件读回来：每件大事一节，节里每个子项一段。没有末尾那行注释的，是本人自己写的，只记着这天有一篇。 */
export const parseBrief = (file: string, day: string): Brief => {
  const mark = readMark('journal', file)
  if (mark === null) return { day, isOwn: true, sections: [], at: '', count: 0, covers: '' }
  const body = file.slice(0, mark.index).replace(/^---\n[\s\S]*?\n---\n/, '').replace(/^# .*$/m, '')
  const heads = [...body.matchAll(/^## (.+)$/gm)]
  const sections = heads
    .map((h, i) => {
      const part = body.slice(h.index + h[0].length, heads[i + 1]?.index ?? body.length)
      const subs = [...part.matchAll(/^### (.+)$/gm)]
      const items = subs.map((sub, j) => ({ name: (sub[1] ?? '').trim(), text: part.slice(sub.index + sub[0].length, subs[j + 1]?.index ?? part.length).trim() })).filter(x => x.text !== '')
      const name = (h[1] ?? '').trim()
      // 从另一种语言的库搬来的，没归类的那一节也对得上
      return { name: /^(?:未归类|Unsorted)$/.test(name) ? unsorted() : name, text: part.slice(0, subs[0]?.index ?? part.length).trim(), items }
    })
    .filter(x => !RELATED.includes(x.name) && (x.text !== '' || x.items.length > 0))
  return { day, isOwn: false, sections, at: mark.at, count: mark.count, covers: mark.covers }
}

/** 事项模板开头的说明，新建模板时写进去。 */
export const TEMPLATE_HEAD = `<!--
这是 welltold 的事项模板。记速记、写日记的时候，都按这里的事项来分。
一级标题是大事项，二级标题是它下面的子项，最多两级。
AI 每提炼出一件新的大事项或子项，会在这里留一条，标题下面的注释记着它是哪天、从哪条速记来的。
你可以直接改这个文件：改名字、合并、删掉都行。之后新记的按你改的来分，已经记下的不会跟着改。
事项在侧边栏里的先后，点侧边栏上方的“调整顺序”来改，和这个文件里的先后无关。
-->
`
const TEMPLATE_HEAD_EN = `<!--
This is welltold's topic list. Notes and journal pages are filed under the topics here.
A level-one heading is a topic. A level-two heading is a subtopic of the topic above it. There are only these two levels.
When the AI comes across a new topic or subtopic, it adds an entry here. The comment under the heading says which day and which note it came from.
You can edit this file: rename, merge or delete entries. New notes will follow your changes; notes already saved stay as they are.
To change the order of topics in the sidebar, use "Reorder" at the top of the sidebar. The order in this file has no effect there.
-->
`

/** 注释里的字换成空格，行数不变：找标题时不会把注释里的行当成标题。 */
const blank = (file: string) => file.replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' '))

const headsOf = (file: string) =>
  blank(file)
    .split('\n')
    .flatMap((line, at) => {
      const h = /^(#{1,2})[ \t]+(\S.*)$/.exec(line)
      return h === null ? [] : [{ at, level: (h[1] ?? '').length, name: (h[2] ?? '').trim() }]
    })

/** 读事项模板：一级标题是大事项，二级标题是它下面的子项；前面没有大事项的子项不认。 */
export const parseTemplate = (file: string): Matter[] => {
  const out: Matter[] = []
  for (const h of headsOf(file)) {
    if (h.level === 1) out.push({ name: h.name, items: [] })
    else out.at(-1)?.items.push(h.name)
  }
  return out
}

/** 在事项模板里留一条：没有这件大事就加在最后，没有这个子项就加在这件大事的末尾；已经有的原样返回。标题下面的注释记着哪天起、从哪条进展来的。 */
export const addToTemplate = (file: string, matter: string, item: string, day: string, title: string) => {
  if (matter === '') return file
  const base = (file.trim() === '' ? wx(TEMPLATE_HEAD, TEMPLATE_HEAD_EN) : file).replace(/\n+$/, '')
  const lines = base.split('\n')
  const heads = headsOf(base)
  const since = wx(`${day} 起`, `Since ${day}`)
  const from = `${since}${wx('，第一条速记：', '. First note: ')}${title.replace(/<!--|-->/g, '')}`
  // 大事项和子项一起新建时，来历只写在子项下面，不重复
  const made = (level: string, name: string, note = from) => [`${level} ${name}`, '', `<!-- ${note} -->`]
  const top = heads.find(h => h.level === 1 && sameName(h.name, matter))
  if (top === undefined) return `${[...lines, '', ...made('#', matter, item === '' ? from : since), ...(item === '' ? [] : ['', ...made('##', item)])].join('\n')}\n`
  if (item === '') return file
  const end = heads.find(h => h.level === 1 && h.at > top.at)?.at ?? lines.length
  if (heads.some(h => h.level === 2 && h.at > top.at && h.at < end && sameName(h.name, item))) return file
  let cut = end
  while (cut > top.at + 1 && (lines[cut - 1] ?? '').trim() === '') cut--
  return `${[...lines.slice(0, cut), '', ...made('##', item), ...(end < lines.length ? ['', ...lines.slice(end)] : [])].join('\n')}\n`
}

/*
 * 本地索引，照卡帕西 llm-wiki 的分法：
 * 原料是每轮记下的进展（速记/，只增不改），别的都由它整理出来；
 * 归纳层是每件大事一张事项页（索引/事项/，AI 写，记了新的就更新）和按名字查的索引（索引/名字索引.md，程序列）；
 * 总目录（索引/总目录.md）是入口，给人和模型指路；日志（索引/日志.md）只往后加，记每次维护。
 */

/** 事项页的文件名：名字里不能当文件名的字换成横杠。 */
export const pageName = (matter: string) => `${matter.replace(/[\\/:*?"<>|\r\n\t]+/g, '-').replace(/^\.+/, '').trim().slice(0, 60)}.md`

/** 给写事项页的模型看的记录：从早到晚，每条带日期、标题和子项。给了 from，每条前面再写上编号，从 from + 1 数起。 */
export const pageMaterial = (entries: readonly Entry[], from = -1) =>
  entries.map((x, i) => [`${from < 0 ? '' : `[${from + i + 1}] `}${x.day} ${x.time} ${x.title}${x.item === '' ? '' : wx(`〔子项：${x.item}〕`, ` [Subtopic: ${x.item}]`)}`, ...x.lines.map(l => l.text), ...x.changed.map(changedText), ...(x.note === '' ? [] : [x.note])].join('\n')).join('\n\n')

/** 一件事现在走到哪，前面写上“当前进展”。 */
export const nowLine = (said: string) => `${wx('当前进展：', 'Status: ')}${said}`

/** 正文里的日期链到那一天当时记下的进展；交回给模型之前再去掉，免得它照着编。 */
export const linkDays = (body: string, days: ReadonlySet<string>) =>
  body.replace(wx(/（[^（）\n]*）|^- \d{4}-\d{2}-\d{2}/gm, /（[^（）\n]*）|(?<!\])\([^()\n]*\)|^- \d{4}-\d{2}-\d{2}/gm), part => part.replace(/\d{4}-\d{2}-\d{2}/g, day => (days.has(day) ? `[${day}](<${dayLink('../../', day)}>)` : day)))
export const unlinkDays = (body: string) => body.replace(/\[(\d{4}-\d{2}-\d{2})\]\(<[^>]*>\)/g, '$1')

/** 一件大事里提到过的名字，提得多的在前。 */
const namesIn = (entries: readonly Entry[]) => {
  const counts = new Map<string, number>()
  for (const n of entries.flatMap(x => x.names)) counts.set(n.name, (counts.get(n.name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || byName(a[0], b[0])).map(([name]) => name)
}

/** 和这件大事有关的别的大事：至少有两个名字两边都提到过。 */
const kinOf = (matter: string, all: readonly Entry[]) => {
  const mine = new Set(namesIn(all.filter(x => x.matter === matter)))
  return mattersOf(all.filter(x => x.matter !== '' && x.matter !== matter))
    .map(m => ({ name: m.name, shared: namesIn(all.filter(x => x.matter === m.name)).filter(n => mine.has(n)) }))
    .filter(k => k.shared.length > 1)
}

/** 名字索引里的一个名字，链到它那一节。 */
const nameLink = (up: string, name: string) => `[${unbracket(name)}](<${up}${inIndex('names')}#${name.replace(/[!"#$%&()*+,.:;<=>?@^`{|}~/[\]\\]/g, ' ').replace(/\s+/g, ' ').trim()}>)`

/** 相关里最多列几份文档。 */
const DOCS_MOST = 12
/** 事项页里由程序列的两节：相关内容和速记清单。 */
export const programParts = (matter: string, entries: readonly Entry[], all: readonly Entry[], base: string): string[] => {
  // 放在记录文件夹里的文档用相对链接，在 Obsidian 里点开就是那一篇，也算进反向链接
  const hrefHere = (l: CardLink) => (base !== '' && l.target.startsWith(`${base}/`) ? `../../${l.target.slice(base.length + 1)}` : hrefOf(l))
  const docs = new Map<string, string>()
  for (const x of newestFirst(entries)) for (const l of x.lines) if (l.link !== null && !docs.has(l.link.target)) docs.set(l.link.target, `  - [${unbracket(l.link.label)}](<${hrefHere(l.link)}>)${wx('：', ': ')}${x.day} ${x.title}`)
  const kin = kinOf(matter, all)
  const names = namesIn(entries)
  const links = [
    ...(docs.size === 0 ? [] : [wx('- 文档：', '- Documents:'), ...[...docs.values()].slice(0, DOCS_MOST)]),
    ...(kin.length === 0 ? [] : [wx('- 相关事项：', '- Related topics:'), ...kin.map(k => `  - [${unbracket(k.name)}](<${pageName(k.name)}>)${wx(`（都提到 ${list(k.shared.slice(0, 4))}）`, ` (both mention ${list(k.shared.slice(0, 4))})`)}`)]),
    ...(names.length === 0 ? [] : [`- ${wx('涉及：', 'Mentions: ')}${list(names.map(n => nameLink('../', n)))}`]),
  ]
  return [
    ...(links.length === 0 ? [] : [related(), '', ...links, '']),
    wx('## 速记清单', '## All notes'),
    '',
    wx('新的在前，点标题看原文。', 'Newest first. Open a title to read the original note.'),
    '',
    ...[...entries]
      .reverse()
      .map(x => `- ${x.day} ${x.time} [${unbracket(x.title)}](<${dayLink('../../', x.day, x)}>)${x.item === '' ? '' : ` · ${x.item}`}${x.source === '' ? '' : ` · ${wx('来自', 'from')} ${x.source}`}`),
    '',
  ]
}
/** 没有请 AI 写过的那件事，也放一张：只有程序列的相关内容和速记清单。末尾的注释不一样，读回来不当成写好的事项页。 */
export const listFile = (matter: string, entries: readonly Entry[], all: readonly Entry[] = entries, base = '') =>
  [`# ${matter}`, '', ...programParts(matter, entries, all, base), `<!-- welltold ${wx(`事项清单 · 依据 ${entries.length} 条`, `topic list · from ${many(entries.length, 'note')}`)} -->`, ''].join('\n')

/** 事项页停更过没有：'' 是现在还停着，一个时刻是停过、那一刻又接着写了，null 是没停过。 */
export type Halt = string | null
/** 停更期间落下的：写过的那页跟不上记录了，或者压根没写过。重新开通以后，只看开通那一刻落没落下；补写好了就不算，之后新记的照平常攒着。 */
export const isStale = (halt: Halt, page: Page | undefined, mine: readonly Entry[]) => {
  if (halt === null) return false
  const then = halt === '' ? mine : mine.filter(x => `${x.day} ${x.time}` < halt)
  return page === undefined ? then.length > 0 : page.covers !== storyCover(then) && page.covers !== storyCover(mine) && (halt === '' || page.at < halt)
}
/** 只列速记的那张清单，能写在这里：空着，或者原来就是清单。写好的事项页和本人自己写的都不盖。 */
export const isListHere = (file: string) => file.trim() === '' || /<!-- welltold (?:事项清单|topic list) · /.test(file)

/** 把模型写的一件事这一周的变化读出来：几步，和这周走到哪；没说走到哪的不能用。写回文件也是这个格式。 */
export const parseTold = (raw: string): Pick<WeekPart, 'steps' | 'now'> | null => {
  const text = unlinkDays(raw)
  const now = /^\**(?:截至本周|这周走到|Now)\**[：:]\**[ \t]*(.+)$/m.exec(text)?.[1]?.replace(/\*\*/g, '').trim() ?? ''
  // 去掉没定的那半句以后，句尾可能剩个逗号分号；一律收成句号
  const said = now.replace(/[，,、；;：:\s]+$/, '')
  const whole = isEnglish(said) ? said.replace(/([^.!?…”")])$/, '$1.') : said.replace(/([^。！？!?…”」）)])$/, '$1。')
  return whole === '' ? null : { steps: stepsIn(text).slice(0, 5), now: whole }
}

/** 一件事到这一周开始前走到了哪：最近写过它的那一篇周记里说的；一篇都没有就是空的。 */
export const beforeOf = (weeks: readonly Week[], name: string, id: string) =>
  [...weeks].sort((a, b) => (a.id < b.id ? 1 : -1)).find(w => w.id < id && w.parts.some(p => p.name === name))?.parts.find(p => p.name === name)?.now ?? ''

/** “截至本周”那句里说没做完的话：写周记的规矩要求要紧的还没做、没验过的都用半句带上。停掉的事不算没做完。 */
const UNDONE = /还(?:没|未|缺|差|剩)|尚未|未完成|没做完|做到一半/
const DROPPED = /停更|停掉|不做了|不再做|放弃|搁置|告一段落/
const UNDONE_EN = /\byet\b|\bstill (?:needs?|has to|have to|to do|missing|unfinished|untested)\b|\b(?:un(?:finished|tested)|incomplete)\b|\bhalf(?:way)?[ -](?:done|finished|through|built)\b|\b(?:not|never|hasn['’]t been|isn['’]t|aren['’]t|haven['’]t been) (?:been )?(?:done|finished|tested|tried|checked|built|complete)\b/i
const DROPPED_EN = /\b(?:abandoned|shelved|on hold|paused|discontinued|called off|no longer (?:pursued|being worked on)|work (?:has |on it )?(?:has )?stopped)\b/i

/** 上一周没做完、这一周又没进展的事，上一周记得多的在前，最多三件。再早的、看不出没做完的都不列，去“按事项”里看。 */
export const leftOver = (entries: readonly Entry[], weeks: readonly Week[], day: string) => {
  const days = weekOf(day)
  const parts = weeks.find(w => w.id === weekId(shiftDay(days[0] ?? '', -7)))?.parts ?? []
  return parts
    .filter(p => wx(UNDONE, UNDONE_EN).test(p.now) && !wx(DROPPED, DROPPED_EN).test(p.now) && !entries.some(x => x.matter === p.name && days.includes(x.day)))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
}

/** 周记写法的版本：改了写法就换一个，旧的会照新写法重写。 */
const WEEK_EDITION = '周记 3'
/** 周记里还没定的话：几步里的整句去掉；“截至本周”只去掉没定的那半句，不然整行都没了，这一节就存不成。重写过一遍还是整句都像没定的，isLast 就留着原话。 */
export const settledTold = (text: string, isLast = false) =>
  text
    .split('\n')
    .map(line => {
      const [, head = '', said = ''] = /^(\**(?:截至本周|这周走到|Now)\**[：:]\**[ \t]*)(.+)$/.exec(line.trim()) ?? []
      return head === '' ? settled(line).text : `${head}${settledTitle(said) || (isLast ? said : '')}`
    })
    .join('\n')

/** 一件事这一周的指纹：上周走到哪变了，也算旧的。 */
export const weekCover = (entries: readonly Entry[], before: string) => storyCover(entries, `${WEEK_EDITION}\n${before}`)
/** 一周里的每件大事：它这一周的记录、上周走到哪，和照这些写出来该是什么指纹。没归类的不写进周记。 */
export const weekRows = (entries: readonly Entry[], weeks: readonly Week[], day: string) => {
  const days = weekOf(day)
  const inWeek = entries.filter(x => x.matter !== '' && days.includes(x.day))
  return mattersOf(inWeek).map(m => {
    const mine = inWeek.filter(x => x.matter === m.name)
    const before = beforeOf(weeks, m.name, weekId(day))
    return { name: m.name, entries: mine, before, covers: weekCover(mine, before) }
  })
}

/**
 * 周记文件：标准 Markdown，一周一页，每件大事一节：截至上周的进展、中间的几步、截至本周的进展。
 * 每节末尾的注释记着它依据了几条，哪件事有新记的，就只重写那一节；末尾的“相关内容”由程序列。
 */
export const weekFile = (day: string, parts: readonly WeekPart[], entries: readonly Entry[], before: string, at: string) => {
  const days = weekOf(day)
  const [first = '', last = ''] = [days[0], days.at(-1)]
  const active = days.filter(d => entries.some(x => x.day === d))
  return [
    `---\nweek: ${weekId(day)}\n---`,
    `# ${wx(`${fileDay(first)} 到 ${fileDay(last)}`, `${fileDay(first)}${first.slice(0, 4) === last.slice(0, 4) ? '' : `, ${first.slice(0, 4)}`} – ${fileDay(last)}, ${last.slice(0, 4)}`)}`,
    ...parts.map(p =>
      [
        `## ${p.name}`,
        ...(p.before === '' ? [] : [`${wx('截至上周：', 'Before: ')}${p.before}`]),
        ...(p.steps.length === 0 ? [] : [linkDays(p.steps.map(x => `- ${x.day} ${stepText(x)}`).join('\n'), new Set(active))]),
        `${wx('截至本周：', 'Now: ')}${p.now}`,
        `<!-- welltold ${wx(`这一节 · 依据 ${p.count} 条`, `section · from ${many(p.count, 'note')}`)} · ${p.covers} -->`,
      ].join('\n\n'),
    ),
    [
      related(),
      '',
      ...(parts.length === 0 ? [] : [`- ${wx('本周事项：', 'Topics: ')}${list(parts.map(p => `[${unbracket(p.name)}](<../../${placeOf('topics')}/${pageName(p.name)}>)`))}`]),
      `- ${wx('本周速记：', 'Notes: ')}${list(active.map(d => `[${d}](<${dayLink('../../', d)}>)`))}`,
      ...(before === '' ? [] : [`- ${wx('上一篇：', 'Previous week: ')}[${before.slice(before.lastIndexOf('/') + 1).replace(/\.md$/, '')}](<../${before}>)`]),
    ].join('\n'),
    `${markOf('weekly', at, entries.length)}\n`,
  ].join('\n\n')
}

/** 把周记文件读回来：每件事一节。没有末尾那行注释的，是本人自己写的，返回 null。 */
export const parseWeek = (file: string): WeekPart[] | null => {
  if (readMark('weekly', file) === null) return null
  return file.split(/^(?=## )/m).flatMap(part => {
    const name = /^## (.+)$/m.exec(part)?.[1]?.trim() ?? ''
    const mark = /<!-- welltold (?:这一节 · 依据|section · from) (\d+) (?:条|notes?) · (\S+) -->/.exec(part)
    const told = parseTold(part)
    if (mark === null || told === null) return []
    return [{ name, before: /^(?:截至上周：|上周走到：|Before: )(.+)$/m.exec(part)?.[1]?.trim() ?? '', ...told, count: Number(mark[1]), covers: mark[2] ?? '' }]
  })
}

const made = () => wx('<!-- welltold 生成，不要手改 -->', '<!-- Generated by welltold. Anything you change here will be overwritten. -->')
const INDEX_HOWTO = '查找内容先看这一页。要接着做某件事，在“事项”里点开它那一页，里面有目的、当前进展和决定，末尾附相关文档和速记。只记得产品、工具、公司或者人的名字，就查名字索引。这里记的是已经定下的事；写着“最近谈到”的还没定。'
const INDEX_HOWTO_EN = 'Start here when you are looking for something. To pick a topic back up, open its page under Topics: it has the purpose, the status and the decisions, with related documents and notes at the end. If all you remember is the name of a product, tool, company or person, look in the name index. What is kept here is settled, except where it says "Latest discussion".'

/** 免费版的说法：每件事只有一张速记清单。 */
const LISTS_HOWTO = '查找内容先看这一页。要接着做某件事，在“事项”里点开它那一页，里面列着这件事的全部速记和相关文档。只记得产品、工具、公司或者人的名字，就查名字索引。这里记的是已经定下的事；写着“最近谈到”的还没定。'
const LISTS_HOWTO_EN = 'Start here when you are looking for something. To pick a topic back up, open its page under Topics: it lists every note on that topic and the related documents. If all you remember is the name of a product, tool, company or person, look in the name index. What is kept here is settled, except where it says "Latest discussion".'

/** 不请 AI 写的时候，用最近定下的那条的标题说现在怎样。 */
const lately = (last: Entry) => wx(`最近定下的是“${last.title}”。`, `Most recently settled: “${last.title}”.`)

/** 总目录：每件有事项页的大事一行，先后和侧边栏一样；下面按时间、按名字各给一条路。由程序生成。weeks 是“周记”文件夹里有的那几篇，路径从那个文件夹算起。停更期间落下的那几件（见 isStale），写最近定下的那条。hasPages 是这一版会不会写讲来龙去脉的事项页，免费版不会。 */
export const indexFile = (pages: readonly Page[], entries: readonly Entry[], briefDays: readonly string[], order: Order = { matters: [] }, weeks: readonly string[] = [], halt: Halt = null, talks: readonly Entry[] = [], hasPages = true) => {
  /** 目的那一列，不写事项页的就不摆。 */
  const why = (text: string) => (hasPages ? ` ${text} |` : '')
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')
  const rows = mattersOf([...entries, ...talks].filter(x => x.matter !== ''), order.matters).flatMap(({ name }) => {
    const talk = talkOf(name, talks, entries)
    const row = mattersOf(entries.filter(x => x.matter === name))[0]
    // 只谈过、什么都还没定的，没有事项页，链到谈的那一天
    if (row === undefined) return talk === undefined ? [] : [`| [${cell(name)}](<../${placeOf('notes')}/${talk.day.slice(0, 4)}/${talk.day}.md>) |${why('—')} ${cell(talkLine(talk))} | ${cell(talk.item) || '—'} | ${talk.day} |`]
    const page = pages.find(p => p.name === row.name)
    const mine = entries.filter(x => x.matter === row.name)
    const isOld = isStale(halt, page, mine)
    if (page === undefined && !isOld) return []
    const now = [page === undefined || isOld ? lately(row.last) : page.now, ...(talk === undefined ? [] : [talkLine(talk)])].join(' ')
    const parts = itemsOf(mine).filter(it => it.name !== '').map(it => it.name)
    return [`| [${cell(row.name)}](<${inIndex('topics')}/${pageName(row.name)}>) |${why(cell(page?.what ?? '') || '—')} ${cell(now)} | ${parts.length === 0 ? '—' : cell(list(parts))} | ${row.last.day} |`]
  })
  const recent = (list: readonly string[], most: number) => [...list].sort().reverse().slice(0, most)
  const names = namesIn(entries)
  return [
    wx('# 总目录', '# Contents'),
    '',
    made(),
    '',
    hasPages ? wx(INDEX_HOWTO, INDEX_HOWTO_EN) : wx(LISTS_HOWTO, LISTS_HOWTO_EN),
    '',
    wx('## 事项', '## Topics'),
    '',
    wx(`| 事项 |${why('目的')} 当前进展 | 子项 | 最近更新 |`, `| Topic |${why('Purpose')} Status | Subtopics | Last note |`),
    `|---|${hasPages ? '---|' : ''}---|---|---|`,
    ...rows,
    '',
    wx('## 按时间找', '## By date'),
    '',
    ...(briefDays.length === 0 ? [] : [`- ${wx('日记，每天一篇：', 'Journal, one page a day: ')}${list(recent(briefDays, 10).map(d => `[${d}](<../${placeOf('journal')}/${d.slice(0, 4)}/${d}.md>)`))}${briefDays.length > 10 ? wx('，更早的在 `日记/<年>/`', '; older ones are in `Journal/<year>/`') : ''}`]),
    ...(weeks.length === 0 ? [] : [`- ${wx('周记：', 'Weekly reviews: ')}${list(recent(weeks, 5).map(w => `[${w.slice(w.lastIndexOf('/') + 1).replace(/\.md$/, '')}](<../${placeOf('weekly')}/${w}>)`))}`]),
    wx('- 速记，当场记下的原文：`速记/<年>/<日期>.md`', '- Notes, as they were first saved: `Notes/<year>/<date>.md`'),
    '',
    ...(names.length === 0
      ? []
      : [wx('## 按名字找', '## By name'), '', `${wx(`[名字索引](<名字索引.md>)里有 ${names.length} 个：`, `The [name index](<Names.md>) has ${many(names.length, 'name')}: `)}${list(names.slice(0, 40).map(n => nameLink('', n)))}${names.length > 40 ? wx('……', ', …') : wx('。', '.')}`, '']),
    ...(hasPages ? [wx('这份索引每次更新都记在[日志](<日志.md>)里。', 'Every update to this index is recorded in the [log](<Log.md>).'), ''] : []),
  ].join('\n')
}

/** 一个名字下面最多列几条。 */
const MENTIONS_MOST = 20
/** 名字索引：进展里提到过的产品、工具、公司、人，每个一节：是什么，哪几条提到过它。由程序生成。 */
export const namesFile = (entries: readonly Entry[]) => {
  const names = namesIn(entries).sort(byName)
  return [
    wx('# 名字索引', '# Name index'),
    '',
    made(),
    '',
    wx('只记得名字，想不起是哪件事，就查这里。每个名字下面列着相关速记，新的在前。', 'Look here when you remember a name but not what it was about. The notes that mention it are listed under each name, newest first.'),
    '',
    ...names.flatMap(name => {
      const mine = newestFirst(entries.filter(x => x.names.some(n => n.name === name)))
      const what = mine.flatMap(x => x.names).find(n => n.name === name && n.what !== '')?.what ?? ''
      return [
        `## ${name}`,
        '',
        ...(what === '' ? [] : [`${what}${wx('。', '.')}`, '']),
        ...mine.slice(0, MENTIONS_MOST).map(x => `- ${x.day} [${unbracket(x.title)}](<${dayLink('../', x.day, x)}>)${x.matter === '' ? '' : x.isTalk === true ? ` · ${unbracket(x.matter)}${wx('，还没定', ', not settled')}` : ` · [${unbracket(x.matter)}](<${inIndex('topics')}/${pageName(x.matter)}>)`}`),
        '',
      ]
    }),
  ].join('\n')
}

/** 已有的名字，最近提到的在前：记新的时候照着写，免得同一样东西有两种叫法。 */
export const knownNames = (entries: readonly Entry[], most = 40) => [...new Set(newestFirst(entries).flatMap(x => x.names.map(n => n.name)))].slice(0, most)

/** 日志开头的说明和一行记录。日志只往后加，每行开头的格式固定，方便按时间或按事项查。 */
export const LOG_HEAD = '# 日志\n\n<!-- welltold 生成，只往后加。每次更新索引记一行：时间、做了什么、哪件事、依据。 -->\n'
export const logHead = () => wx(LOG_HEAD, '# Log\n\n<!-- Generated by welltold, append only. One line per index update: when, what was done, which topic, based on what. -->\n')
export const logLine = (at: string, did: string, matter: string, detail: string) => `- [${at}] ${did} | ${matter} | ${detail}\n`

/** 一天的进展文件里，标题之前的开头，和按记录切开的各段。 */
const cutDay = (file: string) => {
  const at = file.search(/^## \d{1,2}:\d{2} /m)
  return at < 0 ? { head: file.trim(), parts: [] } : { head: file.slice(0, at).trim(), parts: file.slice(at).split(/^(?=## \d{1,2}:\d{2} )/m).map(p => p.trim()) }
}

/** 搬记录时，两边都有同一天的文件：合成一份，按时间排。编号相同的是同一条，以搬过去的 more 为准（可能后来改正过）；别的一条都不丢。 */
export const mergeDays = (had: string, more: string) => {
  const [old, fresh] = [cutDay(had), cutDay(more)]
  const idOf = (part: string) => /<!-- welltold (\S+) · /.exec(part)?.[1] ?? part
  const timeOf = (part: string) => (/^## (\d{1,2}:\d{2})/.exec(part)?.[1] ?? '').padStart(5, '0')
  const ids = new Set(fresh.parts.map(idOf))
  const parts = [...old.parts.filter(p => !ids.has(idOf(p))), ...fresh.parts].sort((a, b) => (timeOf(a) < timeOf(b) ? -1 : timeOf(a) > timeOf(b) ? 1 : 0))
  return `${[old.head === '' ? fresh.head : old.head, ...parts].filter(p => p !== '').join('\n\n')}\n`
}

/** 在 Claude 的设置文件里写上这个插件的一项配置，别的设置原样留着。从插件市场装的，设置里用的是带市场名的全名。 */
export const withOption = (file: string, key: string, value: string | boolean) => {
  let all: Record<string, any>
  try {
    all = file.trim() === '' ? {} : JSON.parse(file)
  } catch {
    throw new Error(tx('Claude 的设置文件读不懂，没有动它', "Claude's settings file couldn't be read, so it was left alone"))
  }
  const isMine = (name: string) => /^welltold(@|$)/.test(name)
  const configs: Record<string, any> = all['pluginConfigs'] ?? {}
  const name = Object.keys(configs).find(isMine) ?? Object.keys(all['enabledPlugins'] ?? {}).find(isMine) ?? 'welltold'
  const mine = configs[name] ?? {}
  return `${JSON.stringify({ ...all, pluginConfigs: { ...configs, [name]: { ...mine, options: { ...mine.options, [key]: value } } } }, null, 2)}\n`
}

const clip = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1)}…` : s)

/** 两个文件夹是不是同一处的活：同一个，或者一个在另一个里面。不知道在哪记的，不算。 */
export const isNear = (a: string, b: string) => a !== '' && b !== '' && (a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`))

/** 和这个文件夹有关的大事项：在这里记过的，加上本人写进模板、还没在哪儿记过的。别处的事不告诉这个会话里的 AI，免得给一家干活时看到另一家的事。 */
export const mattersHere = (entries: readonly Entry[], catalog: readonly Matter[], folder: string): Matter[] => {
  const here = new Set(entries.filter(x => isNear(x.folder, folder)).map(x => x.matter))
  const used = new Set(entries.map(x => x.matter))
  return catalog.filter(m => here.has(m.name) || !used.has(m.name))
}

/**
 * 会话启动时填进上下文的目录：在这个文件夹里干过的每件大事一行（最近有进展的在前），带它现在走到哪一步和事项页的路径。别处的事不提。
 * 停更期间落下的那几件（见 isStale）改说最近定下的是什么，免得把旧进展当成现在的；base 是记录文件夹，没写过事项页的靠它指到清单那一张。
 */
export const digestRows = (pages: readonly Page[], entries: readonly Entry[], folder: string, most = 8, halt: Halt = null, base = '', talks: readonly Entry[] = []) => {
  const rows = recentMatters(withTalks(entries, talks).filter(x => x.matter !== '')).flatMap(({ name }) => {
    const talk = talkOf(name, talks, entries)
    const row = recentMatters(entries.filter(x => x.matter === name))[0]
    if (row === undefined) return talk === undefined || !isNear(talk.folder, folder) ? [] : [wx(`- ${name}：${talkLine(talk)} 速记：${base}/${placeOf('notes')}/${talk.day.slice(0, 4)}/${talk.day}.md`, `- ${name}: ${talkLine(talk)} Notes: ${base}/${placeOf('notes')}/${talk.day.slice(0, 4)}/${talk.day}.md`)]
    const mine = entries.filter(x => x.matter === row.name)
    const page = pages.find(p => p.name === row.name)
    const isOld = isStale(halt, page, mine)
    if ((page === undefined && !isOld) || !mine.some(x => isNear(x.folder, folder))) return []
    const [short, long] = wx([80, 160], [240, 320])
    const now = `${page === undefined || isOld ? clip(lately(row.last), long) : nowLine(clip(page.now, long))}${talk === undefined ? '' : ` ${talkLine(talk)}`}`
    const what = page === undefined || page.what === '' ? '' : `${clip(page.what, short)} `
    const file = page?.file ?? `${base}/${placeOf('topics')}/${pageName(row.name)}`
    return [wx(`- ${row.name}：${what}${now}（最近进展 ${row.last.day}，共 ${row.count} 条）事项页：${file}`, `- ${row.name}: ${what}${now} (last note ${row.last.day}, ${many(row.count, 'note')} in all) Topic page: ${file}`)]
  })
  if (rows.length === 0) return []
  const more = rows.length - most
  return [...rows.slice(0, most), ...(more > 0 ? [wx(`这个文件夹里另有 ${more} 件更早的事，在总目录里。`, `The contents page lists ${many(more, 'older topic')} from this folder.`)] : [])]
}

/** 几段起止时刻一共盖住多少毫秒：重叠的只算一次，from 之前的不算。 */
export const spanOf = (spans: readonly (readonly [number, number])[], from = 0) => {
  let [sum, to] = [0, from]
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    sum += Math.max(0, b - Math.max(a, to))
    to = Math.max(to, b)
  }
  return sum
}

/** 花费的账：一轮一行。只有数字和编号，不写对话里的内容。on 是这一轮在各天干了多少毫秒。 */
export const costLine = (row: CostRow, on: Readonly<Record<string, number>> = {}) =>
  `${JSON.stringify({ session: row.session, id: row.id, usd: Number(row.usd.toFixed(6)), ms: Math.round(row.ms), tokens: row.tokens, ...(row.total === null ? {} : { total: Number(row.total.toFixed(6)) }), ...(row.isRough ? { rough: true } : {}), ...(Object.keys(on).length === 0 ? {} : { on }) })}\n`

/** 把账读回来；写坏的行跳过。 */
export const parseCosts = (file: string): CostRow[] =>
  file.split('\n').flatMap(line => {
    try {
      const r = JSON.parse(line) as Record<string, unknown>
      const n = (key: string) => (typeof r[key] === 'number' && Number.isFinite(r[key]) ? Math.max(0, r[key]) : 0)
      if (typeof r['session'] !== 'string') return []
      return [{ session: r['session'], id: typeof r['id'] === 'string' ? r['id'] : '', usd: n('usd'), ms: n('ms'), tokens: n('tokens'), total: typeof r['total'] === 'number' ? r['total'] : null, isRough: r['rough'] === true }]
    } catch {
      return []
    }
  })

const addCost = (a: Cost, b: Cost): Cost => ({ usd: a.usd + b.usd, ms: a.ms + b.ms, tokens: a.tokens + b.tokens, isRough: a.isRough || b.isRough })

/** 每条速记的花费：没记速记的那几轮，算到同一个会话里接下来的那一条头上。rows 要从早到晚。 */
export const costsOf = (rows: readonly CostRow[]) => {
  const costs: Record<string, Cost> = {}
  const waiting = new Map<string, Cost>()
  for (const { session, id, usd, ms, tokens, isRough } of rows) {
    const had = waiting.get(session)
    const sum = had === undefined ? { usd, ms, tokens, isRough } : addCost(had, { usd, ms, tokens, isRough })
    if (id === '') {
      waiting.set(session, sum)
      continue
    }
    waiting.delete(session)
    const before = costs[id]
    costs[id] = before === undefined ? sum : addCost(before, sum)
  }
  return costs
}

/** 这几条速记一共花了多少；一条都对不上就是 null。 */
export const costOf = (entries: readonly Pick<Entry, 'id'>[], costs: Readonly<Record<string, Cost>>): Cost | null => {
  const found = entries.flatMap(x => costs[x.id] ?? []).filter(c => c.usd > 0 || c.ms > 0 || c.tokens > 0)
  return found.length === 0 ? null : found.reduce(addCost)
}

/** 折合多少美元。十块以内写到分，再多就不写零头。 */
export const moneyText = (usd: number) =>
  usd < 0.01 ? tx('不到 $0.01', 'under $0.01') : usd < 9.995 ? `$${usd.toFixed(2)}` : `$${String(Math.round(usd)).replace(/\B(?=(\d{3})+$)/g, ',')}`

const timeText = (ms: number) => {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return tx('不到 1 分钟', 'under 1 min')
  if (minutes < 60) return tx(`${minutes} 分钟`, `${minutes} min`)
  return `${minutes < 600 ? Number((minutes / 60).toFixed(1)) : Math.round(minutes / 60)} ${tx('小时', 'hr')}`
}

/** 英文按千、百万、十亿缩写：12K、3.4M、1.2B。 */
export const shortNumber = (n: number) => {
  const [size, unit] = n >= 999.5e6 ? [1e9, 'B'] : n >= 999_500 ? [1e6, 'M'] : n >= 1000 ? [1e3, 'K'] : [1, '']
  const x = n / size
  return `${x >= 100 || unit === '' || unit === 'K' ? Math.round(x) : Number(x.toFixed(1))}${unit}`
}
const tokenText = (n: number) =>
  tx(n >= 99_995_000 ? `${Number((n / 1e8).toFixed(1))} 亿` : n >= 10_000 ? `${Math.round(n / 1e4)} 万` : String(n), shortNumber(n))

/** 子项一天的花费算不算特别高：价钱、时间、token 有一样过线就算。大事项都写花费，子项只写特别高的，免得满页都是数字。 */
const HIGH = { usd: 50, ms: 2 * 3_600_000, tokens: 50_000_000 }
export const isHigh = (cost: Cost | null) => cost !== null && (cost.usd >= HIGH.usd || cost.ms >= HIGH.ms || cost.tokens >= HIGH.tokens)

/** 同样三项的短写法，跟在名字旁边用。补算的前面带“约”。 */
export const costBrief = (cost: Cost) => [`${cost.isRough ? tx('约 ', '~') : ''}${moneyText(cost.usd)}`, timeText(cost.ms), `${tokenText(cost.tokens)} ${tx('token', 'tokens')}`].join(' · ')

/** 花费写成一行小字：折算价、AI 干了多久、多少 token。补算的写“约合”。 */
export const costText = (cost: Cost) =>
  [tx(`${cost.isRough ? '约合' : '折合'} ${moneyText(cost.usd)}`, `${cost.isRough ? 'roughly' : 'worth'} ${moneyText(cost.usd)} at API prices`), tx(`AI 用时${cost.ms < 30_000 ? '' : ' '}${timeText(cost.ms)}`, `${timeText(cost.ms)} of AI time`), `${tokenText(cost.tokens)} ${tx('token', 'tokens')}`].join(' · ')
