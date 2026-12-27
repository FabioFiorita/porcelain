export const WALKTHROUGH_GUIDE = `# Hand your work over in Porcelain

The developer reviews this branch in Porcelain. You can add two things to its Walkthrough:

1. A page: one HTML file that explains the work. It is the first thing they see, above the pull request's checks, description and comments, so do not repeat those.
2. Claims: a JSON file that explains every changed file. It becomes the Merge review, where they check one claim at a time against the code until no file is left. Write claims when the change is too large to read file by file, from about 50 files.

Commit first: Porcelain compares the commits of this branch with its base. Then run, from inside the worktree:

porcelain walkthrough add page.html --claims claims.json

When the pull request merges into another branch than the main one, name it, so the claims cover the same files: --base origin/that-branch

Either file can be sent alone, and sending one again replaces it. Keep both outside the repository. "porcelain walkthrough remove" takes everything back. Porcelain reports the files no claim explains and the lines it could not find, so fix those and send it again. A fresh agent that did not see your work then checks each claim against the code.

## Write for a tired reader

- They want the technical side: what changed, how the parts fit together now, which decisions you made and why, what could break, and how to see it working.
- Start with the one thing they must know. Short sentences, everyday words, no praise, nothing said twice. A page takes two or three minutes to read.
- Show instead of telling: a real screenshot, a small diagram, a table, a few lines of code. Use only screenshots you took of this work and numbers you measured. When you did not check something, say so.
- Say what is still open and what you would look at yourself before merging.

## The page

Plain HTML with a <title>. Porcelain adds its own look, in light and dark, so write no colors, fonts or layout. Scripts do not run and nothing is loaded from the network. Images are files next to the page (png, jpg, webp, gif, svg), sent along with it; every image needs alt text.

Begin with a paragraph, since Porcelain already shows the title. Use h2, h3, p, lists, tables, pre, code, blockquote, figure with figcaption, and details with summary for anything long. These classes are ready:

<div class="grid">...</div>                        blocks side by side
<div class="panel">...</div>                       a block with a border
<div class="compare"><figure>...</figure><figure>...</figure></div>   before and after
<p class="stat"><b>47</b> tests removed</p>        one number that matters
<ol class="flow"><li>...</li></ol>                 steps that follow each other
<span class="badge good">Works</span>              also "warn" and "bad"
<p class="note">...</p>                            something to be careful about
<a class="button" href="...">...</a>               also "button secondary"
<pre><del>old line</del><ins>new line</ins></pre>  a change in code

A drawing is inline SVG that uses currentColor, var(--line), var(--accent) and var(--muted).

Links open inside Porcelain:

porcelain:merge-review                    the claims
porcelain:merge-review/your-claim-id      one claim
porcelain:changes                         the whole diff
porcelain:organized                       the diff sorted by what to look at first
porcelain:pull-request                    the pull request
porcelain:diff/path/to/file.ts            one file's change
porcelain:file/path/to/file.ts#L10-L24    lines of a file

## The claims

A JSON array. Each changed file belongs to the first claim that names it.

[
  {
    "id": "calls-end-once",
    "title": "A call is ended in one place",
    "says": "What you state about it, in one or two sentences.",
    "ships": true,
    "parts": [
      {
        "title": "The five hang up paths became one",
        "about": "What this part is.",
        "ask": "The question to ask while reading this code.",
        "proof": "How you know it works: the test, the run, the measurement.",
        "files": ["src/call/end.ts", "src/call/legacy/**"],
        "lines": [{ "path": "src/call/end.ts", "start": 12, "end": 30 }]
      }
    ],
    "compare": [
      {
        "title": "Who may end a call",
        "before": [{ "path": "src/call/legacy/room.ts", "start": 88 }],
        "now": [{ "path": "src/call/end.ts", "start": 14 }],
        "note": "Optional."
      }
    ],
    "watch": [
      { "title": "Reload during a call", "text": "What is weaker now, or not proven.", "lines": [] }
    ]
  }
]

- title: a statement that is true or false, not a topic. id: small letters, numbers and dashes.
- ships: false for tests, tools and documents, which nobody runs in production.
- files: exact paths, folders, or patterns with * and **. A moved file can be named by its old or new path.
- lines: the few changed lines that prove the part. Porcelain shows them from Git, never from you. Add "side": "old" for removed lines; "before" uses the old side by itself.
- compare: decisions made in several places before and in fewer now, one entry for each decision, with every place.
- watch: what you would check yourself. An honest list here is worth more than any claim.
- Aim for 5 to 15 claims, the ones that never reach users first. Only ids, titles and parts are required.
`;
