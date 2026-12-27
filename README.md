# Porcelain

Your agent changed 24 files. Here’s the way through.

Porcelain gives the change to a fresh agent that has never seen it. That agent writes you a **Walkthrough**: a few short steps in an order that makes sense, each with its real code, and the decisions it leaves to you. Ask it anything. The agent that built the feature keeps working.

[Website](https://porcelain.fabiofiorita.com) · [Mac app](https://github.com/FabioFiorita/porcelain/releases) · [App Store](https://apps.apple.com/app/id6796720233) · [Google Play](https://play.google.com/store/apps/details?id=com.fabiofiorita.porcelain) · [npm](https://www.npmjs.com/package/@fabiofiorita/porcelain)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/walkthrough-dark.webp">
  <img alt="The first step of a Porcelain walkthrough: the list of steps on the left, and beside it two sentences, the changed code with a note under one line, and a decision with two options" src=".github/images/walkthrough-light.webp">
</picture>

## Why

Agents write, run and test most of my code now. CI and reviewer agents catch the bugs. What is left for me is product and architecture: the calls a machine should not make alone, and keeping a picture of how the system grows when I did not write a line of it. A diff sorted by file name is a poor place to do either.

Asking the agent that built the feature to explain itself interrupts it, and it answers with everything it already assumes. So Porcelain asks someone else. If an agent with fresh eyes can follow the work, it was built well. If it cannot, you have found what to ask about.

Porcelain does not run your coding agent. It sits beside the one you already use, in the terminal, the desktop app or the editor. It is free, open source and has no account.

## What it does

- **One step at a time.** Each step is a sentence or two above the real code, with notes under the lines they explain and a warning where it is worth slowing down.
- **Reading is reviewing.** The button that ends a step marks its files as reviewed. A changed file that no step covers is listed at the end.
- **Your decisions, in place.** When only you can settle something, the step asks, beside the code it is about. The agent has read your conversations with the builder too, so it can tell you where the work departs from what you asked for.
- **Pictures where they belong.** Screenshots from the pull request sit on the step they show. The agent never edits code and never makes evidence up: no proof, nothing shown.
- **A very large change, down to zero.** Your coding agent can add its own page and a list of claims with `porcelain walkthrough add`. Git puts the numbers and the code beside each claim, the read-only agent checks it, and passing a claim marks its files reviewed.
- **Ask, then publish.** Ask about a step or a line and the walkthrough agent answers. Add the answer to the review as a draft comment, next to the ones you leave on lines and files. Nothing is posted until you publish: one review on the pull request, or Markdown to copy for your coding agent when there is no pull request.
- **The plain diff, too.** The Changes panel lists every committed and uncommitted file with its diff, and shows which ones you reviewed.
- **Made for big repositories.** Pin the files you read, hide the ones you never open, and browse History as a commit graph with a timeline for each file, with commit, pull and push in the same place.
- **Every machine, one place.** Run a server where each repository lives and reach all of them from one Porcelain, locally, over your network or remotely.

## Install

**Mac app.** Download it from [GitHub Releases](https://github.com/FabioFiorita/porcelain/releases). It runs on Apple silicon.

**Server and browser.** On the Linux or Mac machine that holds your repositories, with Git and Node 24 (24.20+) or Node 26 (26.13+). Official Node 26 binaries on Linux also need the distribution’s `libatomic` runtime:

```sh
npx @fabiofiorita/porcelain@latest serve
```

Open the address it prints. Run the pairing command shown in the browser on the server machine, using `npx @fabiofiorita/porcelain@latest pair` in place of `porcelain pair`. Open the link it prints, then choose **Open project** and pick a repository.

On Linux, keep it running as a user service:

```sh
npx @fabiofiorita/porcelain@latest service install
```

**iPhone, iPad and Android.** The phone and tablet apps for 1.8 come in January. Today’s apps connect to 1.7.1 only. Until then, open Porcelain in your phone’s browser. The apps are on the [App Store](https://apps.apple.com/app/id6796720233) and [Google Play](https://play.google.com/store/apps/details?id=com.fabiofiorita.porcelain). Pair your phone’s browser, or the app, from **Devices** in Porcelain’s Settings on your computer.

`npx @fabiofiorita/porcelain@latest --help` lists every command, and the [npm readme](https://www.npmjs.com/package/@fabiofiorita/porcelain?activeTab=readme) covers sharing on your network, updates and recovery.

## Walkthroughs

Porcelain writes walkthroughs through the Claude Code (`claude`) or Codex (`codex`) CLI on the machine that runs the server. Install one and sign in; there is no API key to set up. Choose the writer's model and effort under **Walkthroughs** in Settings. A project's **Walkthrough settings**, in its menu, can choose another writer for that project and turn on automatic walkthroughs.

Choose **Write walkthrough** on a worktree with work to explain, or let the project write one when a pull request is ready for review; automatic writing is off until you turn it on. New commits or edits mark the page out of date and offer **Update**.

The walkthrough agent runs read-only in the worktree: it reads and searches, and never edits. Your hooks and the MCP servers in your own agent configuration are switched off for it.

### Getting the most out of it

A walkthrough is only as rich as what its agent can read: your conversations with your coding agent, a pull request that says what changed and how it was verified, and screenshots uploaded into that pull request's description. The [guide](https://porcelain.fabiofiorita.com/guide) shows what the agent reads and the habits that make a repository agent-ready, with instructions you can paste into your `AGENTS.md`.

## Privacy

Porcelain has no account, no analytics and no server of its own. Your code stays on your machine, with one exception you choose: the walkthrough agent, and commit message generation if you use it, run through your own Claude Code or Codex sign-in, so what they read goes to Anthropic or OpenAI under your account, as in any session you run yourself. That includes what you typed in the coding sessions in that worktree, even about other work, some of the agent's replies, and the parts of recent Claude Code sessions elsewhere that are about the pull request. Porcelain reads your pull requests through the GitHub CLI, signed in as you, and downloads the screenshots in a pull request's description from GitHub's image hosts. It posts a comment only when you click. From January, if you turn on notifications in the phone or tablet app, your computer tells Expo, and Apple or Google, that a Walkthrough is ready, without naming the project, branch or files. The [privacy page](https://porcelain.fabiofiorita.com/privacy) has the details, and the source is right here.

## Contributing

Bug reports and ideas are welcome in [issues](https://github.com/FabioFiorita/porcelain/issues). Before you open a pull request, read [AGENTS.md](AGENTS.md): it holds the judgment calls the automated checks cannot make, and `pnpm check:local` runs those checks.

## License and thanks

Porcelain is released under the [MIT license](LICENSE). Thank you to:

- [T3 Code](https://github.com/pingdotgg/t3code), the main reference. It is an agent harness rather than a companion, and it met many of the same problems on the same stack first, remote environments especially.
- [Pierre](https://pierre.computer), which renders the code, the diffs and the file tree.
- [shadcn/ui](https://ui.shadcn.com), which the web components come from.
