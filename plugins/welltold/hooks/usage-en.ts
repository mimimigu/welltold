/** 用量卡片的英文标题和档位名。那一句话在 quips.ts 里，中英文写在一起。 */
type Range = 'day' | 'week'

export const LEVELS_EN = ['Idle', 'Warm-up', 'On the clock', 'Sprint', 'All out'] as const

/** 每天的一档八句，不是七的倍数，免得每个周一都是同一句。 */
export const TITLES_EN: Record<Range, readonly (readonly string[])[]> = {
  day: [
    ['The agent took it easy', 'The agent showed its face, then vanished', 'The agent ran in low-power mode', 'The agent mostly stared out the window', 'The agent barely warmed its chair', 'The agent said hi and went back to sleep', 'The agent more or less had the day off', 'The agent was on nap duty'],
    ['The agent worked between coffees', "The agent didn't break a sweat", 'A little work, a little rest', 'The agent only stretched its legs', 'The agent left before it got hard', 'Light work, good mood', 'The agent strolled through its to-do list', 'The agent stayed in first gear'],
    ['The agent put in an honest day', 'The agent earned its electricity', 'The agent sat down and stayed down', 'The agent was open for business', 'The agent held a steady cruise', 'Employee of the day: the agent', 'The agent kept its head down', 'The agent just got on with it'],
    ['The agent worked at a jog', 'The keyboard was smoking', 'The agent skipped its coffee', "The agent's feet never touched the ground", "The agent forgot it doesn't eat lunch", 'The agent ran for the last train', 'The agent worked up a sweat', 'The agent could have used two more hands'],
    ['The agent gave it everything', 'Even the server fans asked for a break', 'The agent floored it', 'The agent went all in', 'Full tank in, nothing left', 'The agent had never heard of rest', 'The agent played every position', 'All engines running'],
  ],
  week: [
    ['The agent coasted all week', 'The agent made it a seven-day weekend', 'The agent ran in low-power mode all week', 'The agent more or less had the week off', 'The agent was on nap duty all week'],
    ['A week of work between coffees', "The agent didn't break a sweat all week", 'The agent only stretched its legs', 'A light week, a good mood', 'The agent spent the week in first gear'],
    ['The agent put in an honest week', 'The agent earned its electricity', 'A week at a steady cruise', 'Employee of the week: the agent', 'The agent kept its head down all week'],
    ['The agent jogged through the week', 'The keyboard was smoking', 'The agent forgot about weekends', 'The agent skipped coffee all week', 'The agent worked up a sweat'],
    ['The agent gave it everything', 'Even the server fans asked for a break', 'The agent floored it all week', 'Full tank in, nothing left', 'The agent had never heard of weekends'],
  ],
}

/** 干满两个班的，说顶几天的班。n 是几天，h 是一共多少小时。 */
export const SHIFTS_EN: Record<Range, readonly ((n: number, h: number) => string)[]> = {
  day: [
    n => `One day, ${n} days of work`,
    n => `On a time sheet, that day counts as ${n}`,
    (n, h) => (h > 24 ? `The agent's day had ${h} hours in it` : `${n} workdays packed into 24 hours`),
    n => `You lived one day, the agent worked ${n}`,
    n => `Paid by the day, the agent would bill ${n} days`,
    n => `Others worked one day, the agent worked ${n}`,
    n => `The calendar turned one page, the agent worked ${n} days`,
    n => `The agent did the work of ${n}`,
  ],
  week: [
    n => `One week, ${n} days of work`,
    n => `On a time sheet, that week counts as ${n} days`,
    n => `You lived one week, the agent worked ${n} days`,
    n => `Paid by the day, the agent would bill ${n} days`,
    n => `Others worked five days, the agent worked ${n}`,
  ],
}
