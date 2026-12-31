# welltold

**What did your AI do all day?**

welltold is a Claude Code plugin that quietly takes notes while Claude works, then sums them up by day and by week in a sidebar.

Leave a few sessions running on Friday, and by Monday the answer is somewhere in thousands of words of chat. welltold saves a short note each time something gets settled, with the reason, so Friday is one page you can read. Start a new session in the same folder, and Claude can look up what you decided too.

![Someone scrolls up through a very long chat, gives up, opens the welltold sidebar and finds all of Friday on one page](docs/all-day.gif)

This is what a finished day looks like:

<img src="docs/day.png" width="440" alt="The welltold sidebar, showing one day: a usage card and a summary for each topic">

*The email app and its notes are made up.*

## What's in this repository

This is the source of the free edition:

- a note each time something gets settled
- daily and weekly summaries
- a card showing how hard your agent worked, which you can save as an image
- the topic list, with every note under its topic
- a button that catches up on your last 7 days, if you were already using Claude Code

The full edition also writes a page for each topic and finds patterns across your work. It's a paid product with a free trial, and its source isn't here. You can get it at [welltold.mimimigu.com](https://welltold.mimimigu.com).

Once the full edition is installed, you can open and read every file in it. Only one of them, `hooks/full/shop.ts`, goes online, and it doesn't do that until you press Unlock or Sign in.

## Which one to install

To try everything, install the full edition from [welltold.mimimigu.com/install](https://welltold.mimimigu.com/install). You get the paid parts free for 10 days, no card. To read the code before you run it, install this one. Both take notes the same way.

## Install the free edition

You need a Mac, Claude Code 2.1.299 or later, and a Claude subscription. Windows, Linux, SSH and cloud sessions aren't supported yet. It runs in the terminal and in the Code tab of the Claude desktop app. I use the desktop app myself, so the terminal has had less testing. I haven't tried VS Code.

Paste this into Terminal:

```
claude plugin install welltold --marketplace mimimigu/welltold
```

Start a new session and work as usual. A note appears the first time you settle something. The sidebar opens by itself. If it didn't, which can happen in a narrow terminal window, press **More** above the message box, or type `/welltold-log`.

Don't install both editions at once. To move to the full edition, remove this one first:

```
claude plugin uninstall welltold@welltold-free
```

Your notes stay where they are, and the full edition picks them up from the same folder. If you changed the folder, choose it again in the full edition's Settings.

## Where your notes go

Notes are Markdown files in `~/welltold`, unless you pick another folder in Settings. You can edit them, search them and back them up.

Claude writes the notes and summaries through your own subscription, so they count toward your usage limits. Your text goes to Anthropic for that, as it does in any session. This edition has no server and no account, and the code makes no network requests of its own.

It runs a few small programs that come with your Mac: `date` for the time, `defaults` for the system language and appearance, and `open` when you click a link. When you press **Save image** on a usage card, `sips` turns the card into a PNG in your Downloads folder, and `open` shows it in Finder. The code also names a few Windows and Linux programs, which don't exist on a Mac.

When you change something in the sidebar's Settings, welltold saves it to Claude Code's own `settings.json`.

## Reading the code

Everything is in `plugins/welltold/hooks`:

- `register.tsx` connects to Claude Code and draws the sidebar.
- `rules-en.ts` holds the English instructions Claude gets: what counts as settled, how to write a note, and how to sum up a day or a week. The Chinese ones are in `prompt.ts`, `rules.ts` and `style.ts`.
- `writer.ts` checks what comes back, for example for numbers that aren't in your notes.
- `text.ts` reads and writes the Markdown files.
- `past.ts` reads your last 7 days of conversations on this Mac. It runs only after you press the button, and Claude writes nothing until you press Start.
- `picture.ts` draws the saved usage card. It gets the numbers, the joke and the date, never your notes.
- `edition.ts` and `more.tsx` are where the full edition plugs in. In this one, all they add is a link to it in Settings.

The comments are in Chinese. This repository is generated from the one I work in, so changes land here with each release, not commit by commit.

## Guides

These work with or without welltold:

- [Claude Code deletes your sessions after 30 days. Here's what to keep.](https://welltold.mimimigu.com/claude-code-30-days)
- [Where Claude Code keeps your conversations on a Mac, and how to read them](https://welltold.mimimigu.com/claude-code-session-files)
- [How to pick a project back up in Claude Code after a week away](https://welltold.mimimigu.com/resume-after-a-week)

## Questions and bugs

Open an issue, or write to support@welltold.mimimigu.com.

## License

You can read, use and change the code, but you can't sell it. See [LICENSE](LICENSE). That means it's source-available, not open source.

welltold is made by one independent developer. It isn't made by or connected to Anthropic.
