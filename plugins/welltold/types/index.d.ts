export type CardLink = { label: string; target: string; kind: 'doc' | 'open' }
export type CardLine = { text: string; link: CardLink | null }
export type Card = {
  id: string
  answer: string
  title: string
  time: string
  lines: CardLine[]
  file: string
  /** 这条进展属于哪件大事、它下面的哪个子项；旧卡片没有 */
  matter?: string
  item?: string
  /** 提到的产品、工具、公司、人 */
  names?: Name[]
  /** 这一轮推翻了以前定的哪几处 */
  changed?: Step[]
  /** 记下它的那次 report 调用的编号，用来从侧边栏跳回对话里那一处；后台补写的没有 */
  call?: string
  /** 记下它的会话是在哪个文件夹里开的 */
  folder?: string
  /** 要显示，但给本人的回复还没写：回复交完再接到它下面 */
  isWaiting?: boolean
  /** 什么都还没定，只留一句“谈到哪了” */
  isTalk?: boolean
  /** 不是当时记的，是后来从对话记录里补的：补的那天 */
  late?: string
}
export type OpenDoc = { title: string; text: string }
/** 本人输入一次 /welltold：写好后 card 是那张卡片的编号，没写成 failed 说为什么 */
export type Run = { key: string; card: string | null; failed: string }
/** 进展里提到的一个名字：产品、工具、公司、人；what 是十几个字说它是什么，不知道就空着 */
export type Name = { name: string; what: string }
/** 一件事往前走的一步：day 是哪天；was 是原来定的，空着就是第一次定下、没有推翻什么；now 是现在定的；why 是为什么，不知道就空着 */
export type Step = { day: string; was: string; now: string; why: string }
/** 从本地记录里读回来的一条：id 是汇报编号，matter 是它属于哪件大事（空着就是没归类），item 是这件大事下面的哪个子项（空着就是没分），names 是提到的名字，changed 是这一条推翻了以前定的哪几处，note 是改正说明，source 是它来自哪种 agent 工具（Claude、Codex 等，记录里没写就是空的），session 是写下它的会话，call 是记下它的那次调用的编号（空着就是不知道），folder 是那个会话在哪个文件夹里开的（空着就是不知道），isTalk 是正事谈了、还没定下什么，只留了一句“谈到哪了”，late 是后来从对话记录里补的，写着补的那天 */
export type Entry = { id: string; day: string; time: string; title: string; matter: string; item: string; names: Name[]; lines: CardLine[]; changed: Step[]; note: string; source: string; session: string; call: string; folder: string; isTalk?: boolean; late?: string }
/** 事项模板里的一件大事和它下面的子项 */
export type Matter = { name: string; items: string[] }
/** 一天的日记：isOwn 是本人自己写的那种（只记着有这一篇，不读内容，也不改它），sections 是每件大事一节（text 是没分子项的那部分，items 是每个子项一段），at 是写好的时刻，count 和 covers 是写的时候依据的记录条数和指纹 */
export type Brief = { day: string; isOwn: boolean; sections: { name: string; text: string; items: { name: string; text: string }[] }[]; at: string; count: number; covers: string }
/** 索引里的一张事项页：name 是大事项名，file 是它的路径，what 是这件事是什么，now 是现在走到哪一步，done 是已经做到的几样，open 是还没验过的几样，path 是怎么走到这一步（从早到晚），rules 是现在算数的决定（按子项分），at 是写好的时刻，count 和 covers 是写的时候依据的记录条数和指纹 */
export type Page = { name: string; file: string; what: string; now: string; done: string[]; open: string[]; path: Step[]; rules: Rules[]; at: string; count: number; covers: string }
/** 一个子项下面现在算数的决定：text 是结论，why 是理由；item 空着就是没分子项 */
export type Rules = { item: string; lines: { text: string; why: string }[] }
/** 一件事这一周的变化：before 是上周走到哪（空着就是这周才开始记，或者更早的没写），steps 是中间的几步，now 是这周走到哪，count 和 covers 是写的时候依据的记录条数和指纹 */
export type WeekPart = { name: string; before: string; steps: Step[]; now: string; count: number; covers: string }
/** 一周的周记：id 是 2026-W52 这样的编号，parts 是插件写的，每件事一节；file 是插件写的那份的路径（还没写就是空的），own 是本人自己写的那篇的路径（没有就是空的） */
export type Week = { id: string; parts: WeekPart[]; file: string; own: string }
/** 本人手动排过的大事项先后；没排过的不在里面，按名称接在后面。子项不能手动排，总是最近有记录的在前 */
export type Order = { matters: string[] }
/** 一条速记对应的花费：usd 是按官方单价折算的美元，ms 是 AI 干活的毫秒数，tokens 是读和写的 token 总数，isRough 是事后补算、只能当估计的 */
export type Cost = { usd: number; ms: number; tokens: number; isRough: boolean }
/** 实际用了多少：钱、AI 干活的毫秒数、token */
export type Use = { usd: number; ms: number; tokens: number }
/** 账上的一行，一轮一行：session 是哪个会话，id 是这一轮记下的那条速记（没记就是空的），total 是记这一行时这个会话一共折合多少（补算的没有） */
export type CostRow = Cost & { session: string; id: string; total: number | null }
/** 侧边栏用的全部记录，从早到晚；entries 是定下来的，talks 是谈过、还没定的那几句；costs 是每条速记的花费，按编号找，找不到就是没有对应的；base 是记录放在哪个文件夹，isThere 是它现在能不能用（外接硬盘没接上就不能）；order 是本人手动排的先后；briefs 是写好的日记；catalog 是事项模板里现有的大事项和子项；pages 是索引里写好的事项页；weeks 是写好的周记；uses 是每天实际用了多少，按干活的时刻算，和 costs 按速记归的不是一回事；past 是补记过以前的对话没有：空着是没有，off 是本人说不用，别的是最近一次补记的那天；more 是完整版另外要用的 */
export type Log = { today: string; session: string; base: string; isThere: boolean; entries: Entry[]; talks: Entry[]; order: Order; briefs: Brief[]; catalog: Matter[]; pages: Page[]; weeks: Week[]; costs: Record<string, Cost>; uses: Record<string, Use>; past: string; more: More }
/** 日记和周记写到哪了：busy 是正在写的那几天（周记写的是 2026-W52 这样的编号，洞察写的是 insight），failed 是没写成的那几份和原因 */
export type Drafting = { busy: string[]; failed: { day: string; why: string }[] }
/** 正在改记录放在哪：isOpen 是那一格展开着，isBusy 是正在搬，said 是没搬成的原因 */
export type Moving = { isOpen: boolean; isBusy: boolean; said: string }
/** 把用量卡片存成图片：name 是图片的名字，step 是正在存、存好了还是没存成，said 是没存成的原因 */
export type Saving = { name: string; step: 'idle' | 'busy' | 'done' | 'failed'; said: string }
/**
 * 补记最近几天的对话，走到哪了。step：idle 是没在补，looking 是在数有多少，ready 是数好了、等本人点头，busy 是正在补，done 是补完了，failed 是没补完。
 * chats、turns 是还没记过的有几个对话、几轮；share 是大约用掉这几天用量的几分之几，算不出是 null；at、of 是正在补第几批、一共几批；made 是已经补了几条；isStopping 是本人叫停了，写完手上这批就停；said 是没补完的原因
 */
export type Past = { step: 'idle' | 'looking' | 'ready' | 'busy' | 'done' | 'failed'; chats: number; turns: number; share: number | null; at: number; of: number; made: number; isStopping: boolean; said: string }
/** 侧边栏翻到哪：tab 是哪个页签，settings 是从页头点进去的设置页，unlock 是开通和登录的那一页；week 是正在看的那一周里的任意一天（空着就是本周）；day 是选中的那天（空着就是这周最近有记录的一天）；open 是展开着的那一条或者那一组（空着就是还没点过，none 是都收起来了），是 sort 就是正在调整顺序；matter 是点开的那件事（空着就是事项列表）；item 是从别处点进来要看的那个子项（空着就是没指定），在“洞察”那一页是正翻到的那张偏好卡片；link 是“洞察”那一页正看着的那处看点 */
export type Spot = { tab: 'day' | 'week' | 'matter' | 'insight' | 'settings' | 'unlock'; week: string; day: string; open: string; matter: string; item: string; link?: string }
/** 侧边栏翻到哪，加上是怎么走到这儿的：trail 是一步步跳过来之前各停在哪，key 是当时点的那个按钮；按“回到……”就照着原路退 */
export type LogView = Spot & { trail?: { at: Spot; key: string }[] }


/** 完整版另外要用的，免费版是空的 */
export type More = Record<string, never>

declare module 'claude-code' {
  interface PluginState {
    welltold: {
      cards: Shaped<Card[]>
      judged: string[]
      /** 这个对话用过的会话编号：改了重发、关了再开，编号会换。跟着对话一起存 */
      chats: string[]
      doc: OpenDoc | null
      runs: Run[]
      log: Shaped<Log>
      drafting: Shaped<Drafting>
      view: Shaped<LogView>
      moving: Shaped<Moving>
      saving: Shaped<Saving>
      past: Shaped<Past>
      /** 现在用的配置，变了就重画 */
      chosen: Shaped<string>
    }
  }
}
