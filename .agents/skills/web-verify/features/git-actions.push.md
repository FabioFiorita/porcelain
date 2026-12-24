# git-actions.push

The first push of a branch links it to its remote copy, so Pull, Fetch and the next push work. The link is left alone when the developer set one, chose another push remote (`remote.pushDefault`, `branch.<name>.pushRemote`) or turned `push.autoSetupRemote` off. A branch that was pushed without a link gets one on its next push, even when there is nothing new. A notice says how many commits went where.

A push goes to a branch of the same name on the remote, never to another one. A branch made with `git switch -c topic origin/main` follows `origin/main`, so its button reads "Push 1 to origin/topic" and its menu "Pull from origin/main" and "Fetch from origin/main"; the push links it to `origin/topic`, and the names go away. If the remote already has that name and this clone has not pushed to it since the branch was made, the push is refused with a command to run, even when it could fast-forward. It is accepted when the remote branch ends in a commit, merge or rebase made on this branch that no other remote branch has, which is how a clone that fetches only `main` pushes again; there the branch keeps following `origin/main`. If it was pushed from here and gained other commits, it is refused too. Porcelain never overwrites a remote branch: it sends the create-only form of `--force-with-lease`, which Git accepts only when the name is free. Settings that make `git push` accept an existing name, such as `push.default=current` or `push.autoSetupRemote`, are followed. A checkout of a pull request that only follows `refs/pull/<n>/head` cannot push.

Git settings that ask for another place win: `push.default` as `upstream` or `tracking`, a push remote (`remote.pushDefault`, `branch.<name>.pushRemote`) or a refspec (`remote.<name>.push`). The button then names that place, at narrow widths too, and the link stays as the developer set it. `push.default=current` also keeps the link. The server refuses a push to a branch of another name that Git was not asked for.

Pushing to a remote whose URL Porcelain cannot use is refused with how to change it, in the Git button's box, which keeps the reason until closed instead of a passing toast; Pull stays unavailable and the branch gains no upstream.

## How to get to it (user POV)

- Git actions → menuitem "Push" (label "Push", description "Send committed changes").
- The Git button itself (left of Git actions) once the tree is clean and the branch is ahead of its upstream: it reads "Push" and how many commits, and runs the push directly.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

`REPO` is `connection.json`’s `fixtures.repositoryPath`. Add a remote with a `git://` URL, which Porcelain refuses (it accepts only a local path, SSH and plain HTTPS):

```sh
git -C "$REPO" remote add origin git://127.0.0.1:9/remote.git
```

`git-actions-push.test.tsx` checks that Pull is unavailable, that Push is refused with its reason until Escape, that a lost response offers Check outcome without pushing again, and that a branch made from a remote copy pushes to its own name.

Not in the test: "Push did not run" is still there after about 6 seconds, longer than a toast lasts. Pull's reason reads "This branch is not linked to a remote branch yet. A push usually links it."

### Observable proof

After a push that worked, `rev-parse --abbrev-ref main@{upstream}` answers `origin/main`; commit again and push again, and the notice reads Pushed 1 commit.

After the refused push, Push did not run stays until Escape; no upstream is configured. Read `rev-parse --abbrev-ref main@{upstream}` failure and empty `config --get branch.main.remote`; retain action request.

## Gotchas

- Use `/^Push/` and `/^Pull/`: menu names include descriptions/reasons. Until the branch status arrives the menu lists Commit… and Amend last commit… (with one small spinner after 400 ms); Push, Pull, Fetch and the stash rows then appear together.
- Remove the fixture remote afterward with `git -C "$REPO" remote remove origin`.
