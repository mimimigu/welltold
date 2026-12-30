/**
 * 两种语言，各管各的：
 * 界面语言（tx）只管看得见的字：标题、按钮、日期、花费，在设置里换。
 * 写作语言（wx）管记下来的东西：文件夹名、文件里的小标题、交给模型的规矩。一份记录库只有一种，建库时定下，以后不变；和界面用哪种语言没有关系。
 * 读文件时两种写法都认，换了界面语言、把记录搬去另一份库，以前记的照样读得出来。
 */
export type Lang = 'zh' | 'en'
let lang: Lang = 'zh'
export const setLang = (to: Lang) => {
  lang = to
}
export const langNow = () => lang
/** 界面上的字，两种语言各写一份，取现在这种。 */
export const tx = <T>(zh: T, en: T): T => (lang === 'zh' ? zh : en)

let writing: Lang = 'zh'
export const setWriting = (to: Lang) => {
  writing = to
}
export const writingNow = () => writing
/** 写进文件、交给模型的字，两种语言各写一份，照这份记录库的写作语言取。 */
export const wx = <T>(zh: T, en: T): T => (writing === 'zh' ? zh : en)
/** 一串东西并成一句，写进文件用。 */
export const list = (all: readonly string[]) => all.join(wx('、', ', '))

/** 几条、几件：英文分单数和复数。 */
export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** 记录库里各样东西放在哪，从库的文件夹算起。beside 是本人自己写了周记时，插件那份的文件名后面加的字。 */
const PLACES = {
  zh: { notes: '速记', journal: '日记', weekly: '周记', topics: '索引/事项', contents: '索引/总目录.md', names: '索引/名字索引.md', log: '索引/日志.md', template: '模板/事项模板.md', beside: '-变化' },
  en: { notes: 'Notes', journal: 'Journal', weekly: 'Weekly', topics: 'Index/Topics', contents: 'Index/Contents.md', names: 'Index/Names.md', log: 'Index/Log.md', template: 'Templates/Topics.md', beside: '-changes' },
} as const
type Place = keyof (typeof PLACES)['zh']
export const at = (what: Place): string => PLACES[writing][what]
/** 索引里的文件互相链的时候用：不带“索引”那一层。 */
export const inIndex = (what: 'topics' | 'names') => at(what).split('/')[1] ?? ''

/** 系统语言写成 zh-Hans-CN、zh_CN.UTF-8、en-US 这样，或者 defaults 列出来的一串：看第一个，是中文就是中文，别的都用英文。 */
export const langOf = (system: string): Lang => (/^zh/i.test(/[a-z]+/i.exec(system)?.[0] ?? '') ? 'zh' : 'en')
/** 一份记录库用哪种写作语言。inside 是库里头一层的文件夹名：已有“速记”的是中文，已有“Notes”的是英文，都没有就是新库，照系统语言。 */
export const writingOf = (inside: readonly string[], system: string): Lang => (inside.includes(PLACES.zh.notes) ? 'zh' : inside.includes(PLACES.en.notes) ? 'en' : langOf(system))

/** 记录搬去另一种写作语言的库：库里的一个相对路径，换成那边的放法。不是插件放的原样返回。 */
export const rehome = (path: string, to: Lang) => {
  const [from, dest] = [PLACES[to === 'zh' ? 'en' : 'zh'], PLACES[to]]
  const key = (Object.keys(from) as Place[]).find(k => path === from[k] || path.startsWith(`${from[k]}/`))
  if (key === undefined) return path
  const rest = path.slice(from[key].length)
  return dest[key] + (key === 'weekly' ? rest.replace(`${from.beside}.md`, `${dest.beside}.md`) : rest)
}
/** 搬过去的日记、周记里，链到库里别处的相对路径也跟着换。 */
export const rehomeLinks = (file: string, to: Lang) => file.replace(/\]\(<((?:\.\.\/)+)([^>]+)>\)/g, (_, up: string, path: string) => `](<${up}${rehome(path, to)}>)`)
