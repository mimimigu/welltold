import type { Entry, Step } from '../types'
import { list, wx } from './lang'
import { BRIEF_RULES, WEEK_RULES } from './rules'
import { BRIEF_RULES_EN, WEEK_RULES_EN } from './rules-en'
import { briefMaterial, cleanBrief, leaks, pageMaterial, parseTold, settled, settledTold, strayInBrief, withoutNumbers } from './text'

/**
 * 把记下的进展写成给人看的日记、事项页、周记：规矩、材料怎么排、写完怎么核对，都在这个文件和 rules.ts、style.ts 里，英文库用的规矩在 rules-en.ts。
 * 都是能直接读的文字，跟着插件一起装到用户的电脑上。
 */
export type Said = { text: string; why: string }
/** 请一个不带会话上下文的模型写。rules 是规矩，given 是材料，most 是最多写多少 token。 */
export type Ask = (rules: string, given: string, most: number) => Promise<Said>
/** 写东西要用到的那几样，不带会话编号、文件夹和链接。 */
export type Slip = Pick<Entry, 'day' | 'time' | 'title' | 'matter' | 'item' | 'note'> & { lines: { text: string }[]; changed: Step[] }
export type WeekAsk = { name: string; before: string; entries: readonly Slip[] }
export type WeekTold = { steps: Step[]; now: string }

export const secret = () => wx('写出来的内容里有疑似密码或密钥', 'the text seems to contain a password or key')
export const badShape = () => wx('写出来的格式不对', 'the text came back in the wrong format')
/** 上次写的不能用，说清哪里不对，让它重写。 */
export const again = (why: string, all: string) => `\n\n${wx('【上次写的不能用】', '[The last version cannot be used] ')}${why}${all}`
export const strayText = (stray: readonly string[]) => wx(`这些数字在给你的内容里找不到：${list(stray)}。改成原来的写法，或者去掉。`, `These numbers are not in what you were given: ${list(stray)}. Write them the way they were given, or leave them out. `)

/** 整句被当成没定去掉了：把原句指给它看，它才知道改哪里。 */
export const notSure = (said: string) => wx(`这些话看着像还没定，存不下来：“${settled(said).dropped.join(' ')}”。只写已经有了的、已经定了的。`, `This reads as if it is not settled yet, so it can't be saved: "${settled(said).dropped.join(' ')}" Say only what exists and what is settled. `)

export const whole = (slips: readonly Slip[]): Entry[] =>
  slips.map(s => ({ ...s, id: '', names: [], source: '', session: '', call: '', folder: '', lines: s.lines.map(l => ({ text: l.text, link: null })) }))

/** 只剩标题、没有内容的，等于什么都没写。 */
const hasWords = (text: string) => /^[ \t]*[^#\s]/m.test(text)

/** 写一天的日记。对不上的数字、整篇都像还没定的，让它改一次；数字还不行就去掉那几句。速记里只有定下来的事，再写还是整篇像没定，多半是认错了，留着原话。 */
export const tellBrief = async (ask: Ask, day: string, slips: readonly Slip[]): Promise<Said> => {
  const material = briefMaterial(whole(slips))
  const allowed = `${material}\n${day}`
  let why = ''
  let full = ''
  const say = async (extra: string, isLast = false) => {
    const r = await ask(wx(BRIEF_RULES, BRIEF_RULES_EN), `${wx('【这一天记下的内容】', '[What was noted that day]')}\n${material}${extra}`, 4000)
    why = r.why
    full = cleanBrief(r.text)
    const { text } = settled(full)
    // 句子去光了的子项，英文库里连标题一起去掉
    return hasWords(text) ? wx(text, text.replace(/^### .+(?:\n+(?=#)|\n*(?![\s\S]))/gm, '').trim()) : isLast ? full : ''
  }
  let text = await say('')
  let stray = strayInBrief(text, allowed)
  if (stray.length > 0 || (text === '' && hasWords(full))) {
    text = await say(stray.length > 0 ? wx(`\n\n【上次写的不能用】这些数字在给你的内容里找不到：${stray.join('、')}。改成原来的写法，或者去掉，重新输出整份。`, again(strayText(stray), 'Output the whole page again.')) : again(notSure(full), wx('重新输出整份。', 'Output the whole page again.')), true)
    stray = strayInBrief(text, allowed)
    // 去掉那几句以后只剩标题的，等于什么都没写
    if (stray.length > 0) text = withoutNumbers(text, stray)
    if (!hasWords(text)) text = ''
  }
  if (text === '') return { text, why: why === '' ? wx('模型什么都没写', 'the model wrote nothing') : why }
  return leaks(text) ? { text: '', why: secret() } : { text, why: '' }
}

/** 写一件事这一周的变化。对不上的数字让它改一次，还不行就去掉那一句。 */
export const tellWeek = async (ask: Ask, { name, before, entries }: WeekAsk): Promise<{ told: WeekTold | null; why: string }> => {
  const material = pageMaterial(whole(entries))
  const prompt = [`\n${wx('【这件事的名字】', '[Name of the topic] ')}${name}`, `${wx('【截至上周】', '[Where it stood before this week] ')}${before === '' ? wx('没有', 'nothing written') : before}`, `${wx('【这一周记下的内容，从早到晚】', '[Notes from this week, oldest first]')}\n${material}`].join('\n\n')
  const allowed = `${name}\n${before}\n${material}`
  const say = async (extra: string, isLast = false) => {
    const r = await ask(wx(WEEK_RULES, WEEK_RULES_EN), `${prompt}${extra}`, 2000)
    return { text: settledTold(r.text, isLast), why: r.why }
  }
  let said = await say('')
  let stray = strayInBrief(said.text, allowed)
  if (said.why === '' && (parseTold(said.text) === null || stray.length > 0)) {
    said = await say(again(stray.length > 0 ? strayText(stray) : wx('最后要有“截至本周：”那一行，写已经有了的、已经定了的，不能只写什么还没定。', 'It must end with a "Now:" line that says what exists and what is settled, not only what is undecided. '), wx('重新输出。', 'Output it again.')), true)
    stray = strayInBrief(said.text, allowed)
  }
  const told = parseTold(stray.length > 0 ? withoutNumbers(said.text, stray) : said.text)
  if (told === null) return { told, why: said.why === '' ? badShape() : said.why }
  return leaks(said.text) ? { told: null, why: secret() } : { told, why: '' }
}
