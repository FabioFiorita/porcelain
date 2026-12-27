import type { APIRoute } from 'astro';
import { mobileAppsInJanuary } from '../mobile-release';
import { expoUpdateDisclosure } from '../privacy';

const llms = `# Porcelain

> Porcelain gives what your coding agent changed to a fresh, read-only agent. It writes you a Walkthrough: a few short steps, in an order that makes sense, each with its real code. You mark files reviewed as you read, answer the few questions only you can settle, and send your comments back.

Agents write the code. Porcelain is where you understand and review it. It never runs the agent that builds. It runs its own read-only agent, through the Claude Code or Codex CLI already installed and signed in on your machine, to write a Walkthrough of a change and answer questions about it. That agent reads the pull request, the diff, the repository and what you asked your coding agent for. It never edits code and never produces evidence: pull request screenshots appear on the step they show, and a step without one shows none.

A step is one or two sentences and then the code they are about, with notes under the line they explain. A step that differs from what you asked for, or does something you might not have agreed to, names what is at stake: Security, Data, Compatibility, Cost or Behavior. Most steps have none. A question only a person can settle comes with its options: choosing one records your answer and changes no code. Porcelain holds the merge until you answer, or until a new commit when you choose something the change does not do yet. Every step counts its files, and marking them reviewed moves you to the next one. You can comment on a step, a file or a line, or ask the agent that wrote the Walkthrough about a step or a line. Nothing is posted until you post it: one review on the pull request, which can approve it or request changes, or Markdown to copy for your coding agent. A Walkthrough is written when you press Write walkthrough, or automatically when a pull request is ready for review on a project where you turned that on. New commits or edits mark it out of date and offer an update. For a very large change, the agent that builds can add its own page and a list of claims, with a prompt you copy from Porcelain: Git supplies the numbers and the code beside each claim, Porcelain's read-only agent checks it, and passing a claim marks its files reviewed.

Around the Walkthrough, Porcelain has a file tree for very large repositories (find, pin, hide, small edits), a commit graph and a timeline for each file, commit, pull and push, and pull requests with their checks, review and merge. It runs on the machine that holds your repositories: the Mac app runs on Apple silicon; the server runs on Linux or Mac and starts with \`npx @fabiofiorita/porcelain@latest serve\`. You read in a browser, the Mac app or the mobile app for iPhone, iPad and Android, locally, over your network or across remote machines. ${mobileAppsInJanuary} Porcelain has no account service or advertising trackers. ${expoUpdateDisclosure} It is open source under the MIT license.

## Pages

- [Porcelain](https://porcelain.fabiofiorita.com/): A small Walkthrough to step through, a real one, who writes it, how your comments go back, and what else is in the app.
- [Guide](https://porcelain.fabiofiorita.com/guide/): What the walkthrough agent reads, instructions to paste into AGENTS.md, how pull request screenshots reach a step, and how to read, answer and update a Walkthrough.
- [Install](https://porcelain.fabiofiorita.com/install/): The Mac app, or a server on Linux or Mac, on the machine that holds your repositories. Then your phone’s browser, and from January the 1.8 app for iPhone, iPad and Android.
- [Privacy](https://porcelain.fabiofiorita.com/privacy/): Local repositories and pairing, your chosen Claude or Codex account, mobile storage, camera use, notifications and the data Expo Update processes to deliver mobile updates.

## Download

- [Mac app](https://github.com/FabioFiorita/porcelain/releases): Apple silicon.
- [App Store](https://apps.apple.com/app/id6796720233): iPhone and iPad. Connects to 1.7.1 only until January.
- [Google Play](https://play.google.com/store/apps/details?id=com.fabiofiorita.porcelain): Android. Connects to 1.7.1 only until January.

## Source

- [GitHub repository](https://github.com/FabioFiorita/porcelain): The server, the apps, the walkthrough agent's prompts, the updater and this site, under the MIT license.
`;

export const GET: APIRoute = () => new Response(llms);
