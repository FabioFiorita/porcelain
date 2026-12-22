import type { APIRoute } from 'astro';
import { expoUpdateDisclosure } from '../privacy';

const llms = `# Porcelain

> Porcelain gives what your coding agent changed to a fresh, read-only agent that writes a guide to it: what changed and why, one step at a time, and the few calls only you can make. Ask it anything while your coding agent keeps working.

Agents write the code. Porcelain is where you understand it. It never runs the agent that builds. It runs its own read-only agent, through the Claude Code or Codex CLI already installed and signed in on your machine, to write a Walkthrough of a change and answer questions about it. The walkthrough agent reads the pull request, the diff and the repository first, then the conversations with the builder, and says which choices were yours and which were an agent's. It never edits code and never produces evidence: pull request screenshots appear on the step they prove, and a step with no proof shows none.

You ask about a call or a step and the walkthrough agent answers. You add an answer to the review as a draft comment, beside the ones you leave on lines and files. Nothing is posted until you publish: one review on the pull request, or Markdown to copy for your coding agent when there is no pull request. A walkthrough is written when you press Write walkthrough, or automatically when a pull request is ready for review on a project where you turned that on. New commits or edits mark it out of date and offer Update.

Around the walkthrough, Porcelain has a file tree for very large repositories (pin files, hide folders), Git history with a per-file timeline, commit, pull and push, and reviewed checkboxes on the changed files. It runs on the machine that holds your repositories: the Mac app runs on Apple silicon; the server runs on Linux or Mac and starts with \`npx @fabiofiorita/porcelain@latest serve\`. You read in a browser, the Mac app or the mobile app for iPhone, iPad and Android, locally, over your network or across remote machines. Porcelain has no account service or advertising trackers. ${expoUpdateDisclosure} It is open source under the MIT license.

## Pages

- [Porcelain](https://porcelain.fabiofiorita.com/): The Walkthrough, how the fresh agent works, comments, files, history and remote environments.
- [Guide](https://porcelain.fabiofiorita.com/guide/): What the walkthrough agent reads, how pull request screenshots reach a step, and the habits that make a repository agent-ready, with instructions to paste into AGENTS.md.
- [Install](https://porcelain.fabiofiorita.com/install/): The Mac app, or a server on Linux or Mac, on the machine that holds your repositories. Then the app for iPhone, iPad and Android.
- [Privacy](https://porcelain.fabiofiorita.com/privacy/): Local repositories and pairing, your chosen Claude or Codex account, mobile storage, camera use and the data Expo Update processes to deliver mobile updates.

## Download

- [Mac app](https://github.com/FabioFiorita/porcelain/releases): Apple silicon.
- [App Store](https://apps.apple.com/app/id6796720233): iPhone and iPad.
- [Google Play](https://play.google.com/store/apps/details?id=com.fabiofiorita.porcelain): Android.

## Source

- [GitHub repository](https://github.com/FabioFiorita/porcelain): The server, the apps, the walkthrough agent's prompts, the updater and this site, under the MIT license.
`;

export const GET: APIRoute = () => new Response(llms);
