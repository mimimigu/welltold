/**
 * 用量卡片上的那一句话。分八种写法，一天换一种，八天一圈；每种里再一句一句往下轮，隔很久才会碰到同一句。
 * 中英文各写各的，同一行说的是同一件事，不逐字对译。挑全世界都认得的东西。
 * 每一句都要带着当天的数：换一天的用量还是一个字不变的，像随便抽的签，不要。
 *
 * 换算用的数都是公开的估算，图个有意思：
 * 看书每小时 14,280 词（Brysbaert 2019）；人一天说 16,000 词（Mehl 2007）；打印一页 500 词、厚 0.1 毫米、重 5 克；排成一行，一个词 1.1 厘米；
 * 电动车一公里 0.189 度；人一天 2000 大卡，合 2.33 度；仓鼠轮子 0.5 瓦；做一个汉堡背后约 2400 升水（Water Footprint Network）；国际空间站 92.7 分钟绕一圈。
 */
export type Facts = { words: number; kwh: number; litre: number; hours: number; tokens: number; level: number; isWeek: boolean; seed: number }
type Say = readonly [zh: string, en: string]
/** 这天的数放不进这一句，就是 null。 */
export type Quip = (f: Facts) => Say | null

const DAY = 24
const YEAR = 24 * 365

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)))
/** 大概数：越大越往整里写。小于 10 又标了 isFine 的留一位小数。 */
const about = (n: number, isFine: boolean): Say => {
  if (isFine && n < 10) return [trim(n, 1), trim(n, 1)]
  const whole = n >= 1000 ? Math.floor(n / 100) * 100 : n >= 100 ? Math.floor(n / 10) * 10 : Math.floor(n)
  const two = Number(n.toPrecision(2))
  return [
    n >= 1e8 ? `${trim(n / 1e8, 1)} 亿` : n >= 1e4 ? `${two / 1e4} 万` : String(whole),
    two >= 1e9 ? `${two / 1e9} billion` : n >= 1e6 ? `${two / 1e6} million` : (n >= 1e4 ? two : whole).toLocaleString('en-US'),
  ]
}
/** 多久：小时、天、个月、年。 */
const long = (hours: number): Say => {
  const [n, zh, en] = hours < 48 ? [hours, '小时', 'hours'] as const : hours < 60 * DAY ? [hours / DAY, '天', 'days'] as const : hours < 2 * YEAR && hours < 1.05 * YEAR ? [hours / (YEAR / 12), '个月', 'months'] as const : [hours / YEAR, '年', 'years'] as const
  const [z, e] = about(n, zh === '年')
  return [`${z} ${zh}`, `${e} ${en}`]
}
/** 把 # 换成数，把 {天}、{day} 换成天或者周。 */
const fill = (f: Facts, [zh, en]: Say, [z, e]: Say): Say => [zh.replaceAll('#', z).replaceAll('{天}', f.isWeek ? '周' : '天').replace(/([万亿]) (?=[\u4e00-\u9fff])/g, '$1'), en.replaceAll('#', e).replaceAll('{day}', f.isWeek ? 'week' : 'day')]

type Key = 'words' | 'kwh' | 'litre' | 'hours'
type Range = { min?: number; max?: number; isFine?: boolean }
/** 够几份：一份是 size。默认 2 到 9999 份，少了没意思，多了没概念。 */
const times = (key: Key, size: number, zh: string, en: string, { min = 2, max = 9999, isFine = false }: Range = {}): Quip => f => {
  const n = f[key] / size
  return n >= min && n <= max ? fill(f, [zh, en], about(n, isFine)) : null
}
/** 要多久：每小时能对付 size 这么多。min、max 是小时。 */
const lasts = (key: Key, size: number, zh: string, en: string, { min = 2, max = Infinity }: Range = {}): Quip => f => {
  const n = f[key] / size
  return n >= min && n <= max ? fill(f, [zh, en], long(n)) : null
}
/** 不换算，直接说：{t} token，{w} 字数，{k} 度电，{l} 升水，{h} 干了多久。level 是至少忙到第几档才说。 */
const line = (zh: string, en: string, level = 0): Quip => f => {
  const small = (n: number) => trim(n, n < 10 ? 1 : 0)
  const big = (n: number): Say => [n >= 1e8 ? `${trim(n / 1e8, 1)} 亿` : `${Math.round(n / 1e4)} 万`, n >= 1e9 ? `${trim(n / 1e9, 1)} billion` : n >= 1e6 ? `${trim(n / 1e6, n < 1e7 ? 1 : 0)} million` : Math.round(n).toLocaleString('en-US')]
  const minutes = Math.max(1, Math.round(f.hours * 60))
  const worked: Say = f.hours < 1 ? [`${minutes} 分钟`, `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`] : [`${small(f.hours)} 小时`, `${small(f.hours)} ${small(f.hours) === '1' ? 'hour' : 'hours'}`]
  const parts: readonly (readonly [string, boolean, Say])[] = [
    ['{t}', f.tokens >= 1e5, big(f.tokens)],
    ['{w}', f.words >= 1e5, big(f.words)],
    ['{k}', f.kwh >= 0.1, [small(f.kwh), small(f.kwh)]],
    ['{l}', f.litre >= 0.1, [small(f.litre), small(f.litre)]],
    ['{h}', f.hours > 0, worked],
  ]
  if (f.level < level || parts.some(([mark, isEnough]) => zh.includes(mark) && !isEnough)) return null
  const put = (text: string, i: 0 | 1) => parts.reduce((s, [mark, , say]) => s.replaceAll(mark, say[i]), text)
  return fill(f, [put(zh, 0), put(en, 1)], ['', ''])
}

/** 够读几遍哪本书。 */
const READ: readonly Quip[] = [
  times('words', 144_000, '《百年孤独》够读 # 遍，家谱总算理清了。', 'One Hundred Years of Solitude, # times over. It finally knows which Aureliano is which.'),
  times('words', 20_000, '苹果的用户协议够读 # 遍，人类目前的纪录是 0 遍。', "Apple's terms and conditions, # times over. The human record is still zero."),
  times('words', 481_000, '《指环王》三部曲够读 # 遍，没问过为什么不骑鹰去。', "The Lord of the Rings, # times over. It never asked why they didn't take the eagles."),
  times('words', 89_000, '《1984》够读 # 遍，老大哥都看累了。', 'Nineteen Eighty-Four, # times over. Big Brother got tired of watching.'),
  times('words', 50_000_000, '英文维基百科读了 #%，还停在字母 A。', '#% of English Wikipedia read. Still on the letter A.', { min: 1, max: 7, isFine: true }),
  times('words', 27_000, '《老人与海》够读 # 遍，那条鱼一次都没保住。', 'The Old Man and the Sea, # times over. He never once got the fish home.'),
  times('words', 1_084_000, '《哈利·波特》全集够读 # 遍，还在等猫头鹰送信。', 'All of Harry Potter, # times over. Still no owl.'),
  times('words', 90_000, '图书馆来电：您借走的 # 本小说，真的都看完了吗？', 'The library called. # novels, all returned. Did you really read them?'),
  times('words', 265_000, '《尤利西斯》够读 # 遍，它说看懂了，先信它。', "Ulysses, # times over. It says it understood. Let's go with that."),
  times('words', 884_000, '《莎士比亚全集》够读 # 遍，没有一遍是为了考试。', 'The complete Shakespeare, # times over, and not once for an exam.'),
  times('words', 47_000, '《了不起的盖茨比》够读 # 遍，派对一次都没请它。', 'The Great Gatsby, # times over. Not one party invitation.'),
  times('words', 660_000, '《福尔摩斯》全集够读 # 遍，现在看谁都像凶手。', 'All of Sherlock Holmes, # times over. Everyone looks guilty now.'),
  times('words', 209_000, '《白鲸》够读 # 遍，聊起鲸鱼来没完没了。', 'Moby-Dick, # times over. Do not ask it about whales.'),
  times('words', 1_267_000, '《追忆似水年华》够读 # 遍，人类读完 1 遍都算成就。', 'In Search of Lost Time, # times over. Most humans stop around page 30.'),
  times('words', 17_000, '《小王子》够读 # 遍，狐狸都被驯服烦了。', 'The Little Prince, # times over. Even the fox is tired of being tamed.'),
  times('words', 655_000, '《悲惨世界》够读 # 遍，全因为一块面包。', 'Les Misérables, # times over, all because of one loaf of bread.'),
  times('words', 122_000, '《傲慢与偏见》够读 # 遍，达西先生还是那么别扭。', 'Pride and Prejudice, # times over. Mr. Darcy is still awkward at parties.'),
  times('words', 430_000, '《堂吉诃德》够读 # 遍，见着风车都绕道走。', 'Don Quixote, # times over. It now walks around windmills.'),
  times('words', 44_000_000, '《大英百科全书》够读 # 遍，抬杠再没输过。', 'The Encyclopaedia Britannica, # times over. Unbeatable on trivia night.'),
]

/** 换成东西有多高、多重、多长、多少份。 */
const SIZE: readonly Quip[] = [
  times('words', 25_000_000, '打印出来叠一摞，有 # 头长颈鹿高，打印机已经辞职。', 'Printed and stacked, # giraffes tall. The printer has resigned.', { max: 60 }),
  times('words', 10, '拆成幸运饼干里的纸条，够塞 # 块，每块都写着“该重构了”。', 'Enough for # fortune cookies. Every one says "time to refactor."', { max: Infinity }),
  times('words', 3_836_000, '排成一行字，有 # 个马拉松那么长，沿途没有补给站。', 'Laid out in one line, # marathons long. No water stations.'),
  times('words', 10_000_000, '全打印出来，有 # 只大熊猫那么重，可爱程度为零。', 'Printed out, it weighs as much as # pandas. Much less cute.', { max: 500 }),
  times('words', 240_000, '存进软盘要 # 张。请插入第 2 张。', 'That fits on # floppy disks. Please insert disk 2.', { min: 3 }),
  times('words', 280_000_000, '打印出来叠一摞，有 # 座比萨斜塔高，而且更歪。', 'Printed and stacked, # Towers of Pisa high, and leaning harder.'),
  times('words', 36_430_000, '排成一行字，已经绕了赤道 #%，还没晕船。', 'Laid out in one line, #% of the way around the equator. Not seasick yet.', { max: 99, isFine: true }),
  times('words', 47, '拆成推文能发 # 条，关注你的人应该跑光了。', 'Split into tweets, # of them. You have no followers left.', { max: Infinity }),
  times('words', 48_000_000, '全打印出来，有 # 架三角钢琴重，搬家公司不接电话了。', 'Printed out, it weighs as much as # grand pianos. The movers stopped answering.', { max: 200 }),
  times('words', 465_000_000, '打印出来叠一摞，有 # 座自由女神像高，她得踮脚才看得到顶。', 'Printed and stacked, # Statues of Liberty high. She needs tiptoes to see the top.'),
  times('words', 31_300_000, '排成一行字，够从伦敦铺到巴黎 # 遍，不用带护照。', 'Laid out in one line, London to Paris # times. No passport needed.'),
  times('words', 22_000_000, '打印出来叠一摞，有 # 辆双层巴士高，先把窗关好。', 'Printed and stacked, # double-decker buses high. Close the window first.', { max: 80 }),
  times('words', 600_000_000, '全打印出来，有 # 头大象重，房间里的那头终于有伴了。', 'Printed out, it weighs as much as # elephants. The one in the room finally has company.'),
  times('words', 1_650_000_000, '打印出来叠一摞，有 # 座埃菲尔铁塔高，巴黎人又要抗议了。', 'Printed and stacked, # Eiffel Towers high. Parisians are protesting again.'),
]

/** 换成人来做，要多久。 */
const HUMAN: readonly Quip[] = [
  lasts('words', 14_280, '换个人不吃不睡地读，得读 #，还没算上厕所。', 'A human reading nonstop would need #. Bathroom breaks not included.'),
  times('words', 626_400, '中世纪的修士抄这么多字，得抄 # 年，手腕先报废。', 'A medieval monk would need # years to copy it all, and a new wrist.'),
  lasts('words', 9_000, '录成有声书要听 #，建议开两倍速。', 'As an audiobook, it runs #. Try it at 2x.'),
  times('words', 4_800_000, '让人照着敲一遍，朝九晚五得敲 # 年，键盘先退休。', 'Typing it all out, nine to five, would take # years. The keyboard retires first.', { max: 900 }),
  times('words', 587_000, '托尔斯泰写《战争与和平》花了 6 年，agent 一{天}够看 # 遍。', 'Tolstoy spent six years on War and Peace. The agent read that much # times in a {day}.'),
  lasts('words', 60_000, '发传真要发 #，对面第一天就没纸了。', 'By fax, it would take #. The other side ran out of paper on day one.', { min: 3 * DAY }),
  lasts('words', 667, '这么多字，够一个话痨说 #，社恐能用一辈子。', "That's # of talking for a chatterbox, or a lifetime for an introvert.", { min: 60 * DAY, max: 60 * YEAR }),
  lasts('words', 1_200, '用摩尔斯电码发出去，要嘀嗒 #，对面早睡着了。', 'In Morse code, # of beeping. The other side fell asleep.'),
  times('words', 409_000_000, '够 # 个人说一辈子的话，多半在聊天气。', 'As many words as # people say in a lifetime. Mostly about the weather.'),
]

/** 电动车能开的路，单位公里。 */
const ROADS: readonly (readonly [zhFrom: string, zhTo: string, from: string, to: string, km: number])[] = [
  ['伯克利', '旧金山', 'Berkeley', 'San Francisco', 22],
  ['硅谷', '旧金山', 'Silicon Valley', 'San Francisco', 60],
  ['慕尼黑', '阿尔卑斯山', 'Munich', 'the Alps', 90],
  ['东京', '富士山', 'Tokyo', 'Mount Fuji', 110],
  ['都灵', '米兰', 'Turin', 'Milan', 145],
  ['布鲁塞尔', '阿姆斯特丹', 'Brussels', 'Amsterdam', 210],
  ['威尼斯', '米兰', 'Venice', 'Milan', 270],
  ['首尔', '釜山', 'Seoul', 'Busan', 325],
  ['巴黎', '阿姆斯特丹', 'Paris', 'Amsterdam', 510],
  ['洛杉矶', '旧金山', 'Los Angeles', 'San Francisco', 615],
  ['巴黎', '米兰', 'Paris', 'Milan', 850],
  ['拉斯维加斯', '旧金山', 'Las Vegas', 'San Francisco', 915],
  ['西雅图', '旧金山', 'Seattle', 'San Francisco', 1300],
  ['丹佛', '旧金山', 'Denver', 'San Francisco', 2000],
  ['芝加哥', '旧金山', 'Chicago', 'San Francisco', 3400],
  ['纽约', '旧金山', 'New York', 'San Francisco', 4670],
]
/** 开得到、又没多出太多的路，挑一条。 */
const road: Quip = f => {
  const near = ROADS.filter(([, , , , km]) => f.kwh / (km * 0.189) >= 1 && f.kwh / (km * 0.189) < 1.6)
  const to = near[f.seed % Math.max(1, near.length)]
  return to === undefined ? null : [`用掉的电，够把电动车从${to[0]}开到${to[1]}，堵车另算。`, `Enough power to drive an electric car from ${to[2]} to ${to[3]}. Traffic not included.`]
}

/** 用掉的电够干什么。 */
const POWER: readonly Quip[] = [
  times('kwh', 0.325, '用掉的电，够把《泰坦尼克号》放 # 遍，那块门板还是只躺一个人。', 'Enough power to play Titanic # times. There was always room on that door.'),
  road,
  times('kwh', 0.686, '用掉的电换算成热量，等于 # 个巨无霸，没要薯条。', 'In calories, the power used equals # Big Macs. Hold the fries.'),
  lasts('kwh', 0.0005, '用掉的电，得让一只仓鼠在轮子上跑 #。', 'A hamster on a wheel would have to run for # to make that much power.', { min: 3 * DAY }),
  times('kwh', 0.2, '用掉的电，够一台 PS5 开 # 小时，一半时间在等更新。', 'Enough power to run a PS5 for # hours, half of them installing updates.'),
  times('kwh', 7.3, '用掉的电，够一部 iPhone 用 # 年，电池先撑不住。', 'Enough power to charge an iPhone for # years. The battery gives out first.', { min: 1.2, max: 80, isFine: true }),
  times('kwh', 0.035, '用掉的电，够烤 # 片吐司，就差有人抹黄油。', 'Enough power to toast # slices of bread. Someone else has to butter them.'),
  times('kwh', 0.336, '用掉的电，够《回到未来》的时光车撑 # 毫秒，来不及穿越。', "Enough to give the DeLorean its 1.21 gigawatts for # milliseconds. Not quite 1955."),
  times('kwh', 0.746, '用掉的电，够一匹马连拉 # 小时的车，马不同意。', "That's one horse pulling for # hours straight. The horse declined."),
  times('kwh', 0.63, '用掉的电，够电动车在摩纳哥赛道跑 # 圈，一次超车都没有。', 'Enough power for # laps of Monaco in an electric car. Zero overtakes.'),
  times('kwh', 0.25, '用掉的电，够吹 # 次头发，agent 一次都没用上。', 'Enough power for # blow-dries. The agent has no hair.'),
  times('kwh', 2.33, '人一天只烧 2.3 度电，agent 用掉的够你活 # 天。', 'Your body runs on 2.3 kWh a day. This would keep you going for # days.'),
  times('kwh', 0.055, '用掉的电，够微波 # 袋爆米花，就差一部好电影。', 'Enough power for # bags of microwave popcorn. Now find a good movie.'),
  times('kwh', 7, '用掉的电，够把《权力的游戏》放 # 遍，结局还是那个结局。', 'Enough power to play all of Game of Thrones # times. The ending never gets better.'),
  times('kwh', 0.122, '用掉的电换算成热量，等于 # 根香蕉，猴子看了都沉默。', 'In calories, the power used equals # bananas. Even the monkeys went quiet.'),
  times('kwh', 0.12, '用掉的电，够一棵圣诞树亮 # 个晚上，邻居该来敲门了。', 'Enough power to light a Christmas tree for # nights. The neighbors have questions.'),
  times('kwh', 1.1, '用掉的电，顶环法车手蹬 # 个赛段，人家全靠两条腿。', "That's what a Tour de France rider pedals out in # stages, on two legs."),
  times('kwh', 8.65, '用掉的电，够把《老友记》放 # 遍，罗斯还在解释那叫暂时分手。', 'Enough power to play all of Friends # times. They were still on a break.'),
  times('kwh', 0.02, '用掉的电，够一部 iPhone 充 # 次，充电线还是找不到。', 'Enough power for # iPhone charges. Nobody can find the cable.', { max: 400 }),
  times('kwh', 29, '用掉的电，够一个美国家庭用 # 天，车库的灯又忘了关。', 'Enough power to run a US home for # days, garage light included.'),
]

/** 给机房降温的水够干什么。 */
const WATER: readonly Quip[] = [
  times('litre', 6, '给机房降温的水，也就够冲 # 次马桶。', 'All that cooling water? About # toilet flushes.'),
  times('litre', 0.2, '给机房降温的水，够一只猫喝 # 天，前提是它肯喝。', 'The cooling water would last a cat # days, if the cat agreed to drink it.'),
  times('litre', 1, '给机房降温的水，够煮 # 盘意大利面，别当着意大利人掰断。', 'Cooling water used: # plates of spaghetti. Do not break it in front of an Italian.'),
  f => {
    const n = 2400 / Math.max(f.litre, 0.001)
    return n < 2 || n > 3000 ? null : fill(f, ['做一个汉堡背后要 2400 升水，agent 干 # {天}才用得完。', 'One burger takes 2,400 liters of water to make. The agent needs # {day}s to use that much.'], about(n, false))
  },
  times('litre', 0.1, '给机房降温的水，够浇 # 次仙人掌，它说够了够了。', 'Enough cooling water to water a cactus # times. Please stop, said the cactus.'),
  times('litre', 0.24, '给机房降温的水，够泡 # 杯茶，英国人点了点头。', 'Cooling water used: # cups of tea. The British nodded.'),
  times('litre', 8, '给机房降温的水，也就够冲 # 分钟的澡，泡沫还没洗掉。', 'Cooling water used: # minutes in the shower. There is still shampoo in your hair.', { min: 1.1, max: 4, isFine: true }),
  times('litre', 8, '给机房降温的水，够冲 # 分钟的澡，把没吵赢的架都吵赢。', 'Cooling water used: # minutes in the shower. Long enough to win every old argument.', { min: 5, max: 90 }),
  times('litre', 0.03, '给机房降温的水，够做 # 杯意式浓缩，喝完今晚别睡了。', 'Cooling water used: # shots of espresso. Nobody sleeps tonight.'),
  times('litre', 4.2, '给机房降温的水，够种 # 颗加州杏仁，一颗就要喝 4 升。', 'Enough cooling water to grow # California almonds. Thirsty little things.'),
  times('litre', 0.025, '给机房降温的水，够冻 # 块冰，威士忌自备。', 'Cooling water used: # ice cubes. Bring your own whisky.'),
  times('litre', 1, '给机房降温的水，够煮 # 碗越南河粉，香菜可以不放。', 'Cooling water used: # bowls of pho. Cilantro optional.'),
  times('litre', 10, '给机房降温的水，够养 # 缸金鱼，它们转头就忘了。', 'Enough cooling water for # goldfish bowls. They have already forgotten.'),
  times('litre', 2, '给机房降温的水，够一个人喝 # 天，医生会很满意。', 'Enough cooling water to drink for # days. Your doctor would be proud.'),
  times('litre', 16.7, '给机房降温的水，消防水带 # 秒就喷完了。', 'All that cooling water? A fire hose would finish it in # seconds.'),
  times('litre', 0.15, '给机房降温的水，够倒满 # 个香槟杯，可惜倒出来是水。', 'Enough cooling water to fill # champagne glasses. Sadly, with water.'),
  times('litre', 150, '给机房降温的水，够放 # 缸洗澡水，小黄鸭自备。', 'Cooling water used: # bathtubs. Bring your own rubber duck.'),
  times('litre', 175, '给机房降温的水，够一头大象喝 # 天，它会记住你的。', 'Enough cooling water to keep an elephant happy for # days. It will remember you.'),
]

/** 太阳光走到哪儿要几个小时。2026 年底，旅行者 1 号离我们刚过一光日。 */
const LIGHT: readonly (readonly [hours: number, zh: string, en: string])[] = [[0.722, '木星', 'Jupiter'], [1.33, '土星', 'Saturn'], [2.67, '天王星', 'Uranus'], [4.18, '海王星', 'Neptune'], [5.5, '冥王星', 'Pluto']]

/** 干活的时间够干什么。 */
const TIME: readonly Quip[] = [
  times('hours', 0.0758, '干活的时间，够演 # 遍《4分33秒》，一个音符都不用弹。', "Time worked: # performances of John Cage's 4'33\". Not a single note."),
  times('hours', 1.545, '干活的时间，够国际空间站绕地球 # 圈，看 # 次日出。', 'Time worked: enough for the space station to circle Earth # times and see # sunrises.'),
  line('干了 {h}，有人到现在还没找到怎么退出 Vim。', '{h} of work. Somewhere, someone is still trying to exit Vim.'),
  times('hours', 0.75, '干活的时间，够装 # 个宜家书架，多出来的螺丝别问。', 'Time worked: # IKEA bookshelves. Do not ask about the leftover screws.'),
  f => {
    const far = LIGHT.filter(([h]) => f.hours >= h).at(-1)
    if (f.hours >= 25) return ['干活的时间，够一束光追上旅行者 1 号，人类没有东西飞得比它更远。', 'Time worked: long enough for light to catch Voyager 1, the farthest thing humans ever sent.']
    return far === undefined ? null : [`干活的时间，够阳光一路飞到${far[1]}，agent 没挪过窝。`, `Time worked: enough for sunlight to reach ${far[2]}. The agent never left its chair.`]
  },
  times('hours', 0.5, '干活的时间，够打 # 通客服电话。您的来电对我们很重要。', 'Time worked: # calls to customer support. Your call is important to us.'),
  times('hours', 1.5, '干活的时间，够踢 # 场足球，中场都没歇。', 'Time worked: # football matches, no halftime.'),
  times('hours', 0.25, '干活的时间，够开 # 次每日站会，幸好一次都没开。', 'Time worked: # daily standups. Thankfully, it skipped them all.'),
  times('hours', 4.17, '干活的时间，够一只树懒爬 # 公里，它已经尽力了。', 'A sloth could cover # km in that time. It is doing its best.', { min: 1.2, max: 200, isFine: true }),
  times('hours', 0.0986, '干活的时间，够把《波西米亚狂想曲》循环 # 遍，邻居都会唱了。', 'Time worked: Bohemian Rhapsody # times. The neighbors know the opera part now.'),
  times('hours', 1, '干活的时间，够在迪士尼排 # 次队，每次玩 3 分钟。', 'Time worked: # lines at Disneyland, for three minutes of ride each.'),
  times('hours', 2, '按世界冠军的速度，够跑 # 个马拉松，膝盖完好。', "At world-record pace, that's # marathons. Knees intact."),
  times('hours', 0.367, '干活的时间，够看 # 集《老友记》，它选了上班。', 'Time worked: # episodes of Friends. It chose work.'),
  times('hours', 0.4167, '连着 # 个番茄钟，一次都没起来走走。', '# pomodoros in a row, zero breaks.'),
  f => {
    if (f.isWeek || f.hours > 24 || (f.hours > 3.5 && f.hours < 4.5)) return null
    return (f.hours < 4 ? line('考拉一天还醒 4 个小时呢，agent 只干了 {h}。', 'Even koalas are awake four hours a day. The agent worked {h}.') : line('考拉一天只醒 4 个小时，agent 干了 {h}。', 'Koalas are awake four hours a day. The agent worked {h}.'))(f)
  },
  times('hours', 0.108, '干活的时间，够煮 # 个溏心蛋，前提是一个一个煮。', 'Time worked: # soft-boiled eggs, one at a time.'),
  times('hours', 7, '干活的时间，够从纽约飞到伦敦 # 趟，行李还没到。', 'Time worked: # flights from New York to London. The luggage is still in New York.'),
  times('hours', 11.4, '干活的时间，够看 # 遍《指环王》加长版，上厕所要挑好时候。', 'Time worked: # viewings of the extended Lord of the Rings. Plan your bathroom breaks.'),
  f => (f.isWeek || f.hours <= 24 ? null : line('蜉蝣的一辈子只有一天，agent 这一天干了 {h}。', 'A mayfly lives one day. The agent fit {h} of work into one.')(f)),
]

/** 仿写：快讯、小票、天气预报、影评…… */
const SPOOF: readonly Quip[] = [
  line('菜谱：{t} token 下锅，大火收汁，出锅只剩一句“搞定了”。', 'Recipe: simmer {t} tokens until reduced to one word: "Done."'),
  line('快讯：一名 agent 干了 {h}，没提加薪，也没问几点下班。', 'Breaking: agent works {h}, asks for neither a raise nor a weekend.'),
  line('小票：读字 {w}，用电 {k} 度，用水 {l} 升。谢谢惠顾。', 'Receipt: {w} words, {k} kWh, {l} L of water. Thank you, come again.'),
  line('干了 {h}，医生劝 agent 歇歇，它请医生把报错贴过来。', 'After {h}, the doctor told the agent to rest. It asked for the error log.'),
  line('影评：片长 {h}，全程一个人对着终端，看哭了。', 'Film review: {h} of someone staring at a terminal. I wept.'),
  line('词条：agent，一{天}能读 {t} token、转头就忘的动物。', 'agent (n.): reads {t} tokens a {day}, remembers none of it.'),
  line('考勤：在岗 {h}，迟到 0 次，上厕所 0 次。', 'Attendance: {h} on the job, late 0, bathroom breaks 0.'),
  line('天气：有 {t} token 过境，请及时保存文件。', 'Weather: {t} tokens passing through. Save your files.'),
  line('寻物启事：{t} token 里丢了一个分号，捡到请归还。', 'Lost: one semicolon, somewhere in {t} tokens. Reward offered.'),
  line('{h}的活，提交说明只写了三个字：小改动。', '{h} of work. The commit message says "minor fixes."'),
  line('室友评价：一{天}用 {k} 度电，但从来不占厕所。', 'Roommate review: uses {k} kWh a {day}, never hogs the bathroom.'),
  line('读了 {t} token，还是没读懂你说的“随便”。', 'Read {t} tokens. Still not sure what you mean by "make it pop."'),
  line('自然纪录片：这只 agent 一{天}要吃 {t} token，才肯安静趴下。', 'Nature documentary: the agent must eat {t} tokens a {day} before it will rest.'),
  line('休斯敦，我们没有问题，只有 {t} token。', 'Houston, we have no problem. We have {t} tokens.'),
  line('四星好评：{t} token 一口没剩，就是话有点多。', 'Four stars. Finished all {t} tokens. Talks a lot.'),
  line('运动记录：步数 0，心率 0，处理 token {t}。', 'Fitness summary: 0 steps, 0 bpm, {t} tokens.'),
  line('干了 {h}，agent 问算不算加班，会议室里没人说话。', '{h} in, the agent asked if this counts as overtime. Nobody spoke.', 2),
  line('从前有个 agent，读了 {t} token，然后等着下一条指令。完。', 'Once upon a time, an agent read {t} tokens and waited for the next prompt. The end.'),
  line('古池塘，{t} token 跳进去，扑通一声响。', 'An old silent pond. {t} tokens jump in. Splash.'),
  line('404：翻遍这 {h}，没找到 agent 的午休。', '404: searched all {h}, lunch break not found.', 1),
  line('自我评价：处理了 {t} token，最大的缺点是太投入。', 'Self-review: handled {t} tokens. Biggest weakness: caring too much.'),
  line('机长广播：本次航班途经 {t} token，请勿合上电脑。', 'This is your captain. We are cruising at {t} tokens. Please keep your laptops open.'),
  line('agent 座运势：宜读 {t} token，忌周五上线。', 'Agent horoscope: {t} tokens in your stars. Avoid Friday deploys.'),
  line('睡眠报告：睡了 0 小时。没数羊，数了 {t} token。', 'Sleep report: 0 hours. Skipped the sheep, counted {t} tokens.', 1),
  line('赛后统计：agent 跑动 {h}，控球率 100%，你在场边喊。', 'Full-time stats: {h} on the pitch, 100% possession. You shouted from the sideline.'),
  line('旅行日记：一{天}逛了 {t} token，一张照片都没拍。', 'Travel diary: saw {t} tokens, took no photos.'),
  line('招聘：一{天}干 {h}，不管饭，反正它不吃。', 'Now hiring: {h} a {day}, no lunch. It does not eat.'),
]

/** 改名言。 */
const QUOTE: readonly Quip[] = [
  line('苏格拉底说自己无知，agent 说 {t} token 全懂了。', 'Socrates knew that he knew nothing. The agent read {t} tokens and feels confident.'),
  line('我来，我见，我处理了 {t} token。', 'I came, I saw, I processed {t} tokens.'),
  line('明天是新的一天，读过的 {t} token 全忘光。', 'Tomorrow is another day. The {t} tokens are already forgotten.'),
  line('给我一个支点，我能撬动地球。给 agent {k} 度电，它先写个测试。', 'Give me a lever and I will move the world. Give an agent {k} kWh and it writes a test first.'),
  line('幸福的代码都相似，不幸的代码让 agent 忙了 {h}。', 'All happy builds are alike. The unhappy ones took {h}.'),
  line('罗马不是一天建成的，那时候还没有 {t} token。', 'Rome was not built in a day. Rome did not have {t} tokens.'),
  line('“我会回来的。”agent 说这话，已经是 {t} token 以前了。', '"I\'ll be back," said the agent, {t} tokens ago.'),
  line('天才是 1% 的灵感，加 {k} 度电。', 'Genius is 1% inspiration and {k} kWh.'),
  line('生存还是毁灭？agent 想了 {t} token，决定先跑测试。', 'To be or not to be? {t} tokens later, the agent ran the tests.'),
  line('愿 {t} token 与你同在。', 'May the {t} tokens be with you.'),
  line('上帝不掷骰子，agent 掷了 {h}。', 'God does not play dice. The agent rolled them for {h}.'),
  line('我思故我在。agent 想了 {h}，应该很在了。', 'I think, therefore I am. It thought for {h}, so it very much is.'),
  line('{t} token 的行程，始于一句“帮我看看”。', 'A journey of {t} tokens begins with "can you take a look?"'),
  line('知识就是力量，这一{天}的力量是 {k} 度电。', 'Knowledge is power. That {day}, {k} kWh of it.'),
  line('人不能两次踏进同一条河，agent 能把同一个文件读成 {t} token。', 'No one steps in the same river twice. The agent read the same file for {t} tokens.'),
  line('你的一小步，agent 的 {t} token。', 'One small prompt for you, {t} tokens for the agent.'),
  line('条条大路通罗马，agent 挨条试了一遍，花了 {h}。', 'All roads lead to Rome. The agent tried every one. It took {h}.'),
  line('“要像水一样，朋友。”于是用掉了 {l} 升。', 'Be water, my friend. That {day}, {l} liters of it.'),
  line('牛顿站在巨人的肩膀上，agent 站在 {t} token 上。', 'Newton stood on the shoulders of giants. The agent stood on {t} tokens.'),
  line('未经检查的代码不值得上线，agent 检查了 {t} token。', 'Unexamined code is not worth shipping. The agent examined {t} tokens.'),
  line('人生像一盒巧克力，agent 一口气尝了 {t} token。', 'Life is like a box of chocolates. The agent tried {t} tokens in one sitting.'),
  line('时间就是金钱，agent 这一{天}花了 {h}。', 'Time is money. The agent spent {h} of it.'),
]

/** 八种写法的先后：正经换算和耍宝的岔开。 */
export const KINDS: readonly (readonly Quip[])[] = [READ, SPOOF, TIME, WATER, QUOTE, SIZE, POWER, HUMAN]

/**
 * 这一天、这一周说哪一句，[中文, 英文]。past 是从头到今天每天的数，最后一个是要说的这天：
 * 连着八天八种写法各来一次；一种里头，挑最久没说过的那句。从头推一遍，所以同一天每次打开都一样。
 */
export const quip = (past: readonly Facts[]): Say => {
  const last = new Map<Quip, number>()
  let said: Say = ['', '']
  past.forEach((f, at) => {
    const round = Math.floor(f.seed / KINDS.length)
    // 每圈错开一格，免得标题和写法总是同样的搭配
    const kind = KINDS[(f.seed + round) % KINDS.length] ?? SPOOF
    // 这种写法一句都说不上的，换成仿写
    for (const list of [kind, SPOOF]) {
      const fits = list.flatMap(q => {
        const say = q(f)
        return say === null ? [] : [{ q, say, when: last.get(q) ?? -1 }]
      })
      const best = fits.reduce<(typeof fits)[number] | null>((a, b) => (a === null || b.when < a.when ? b : a), null)
      if (best === null) continue
      last.set(best.q, at)
      said = best.say
      return
    }
    said = ['', '']
  })
  return said
}
