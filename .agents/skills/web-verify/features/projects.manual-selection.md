# projects.manual-selection

A repository is registered only when the owner browses to it and opens it; opening the app never discovers or registers other repositories, and the Open project dialog offers no "found on this machine" list.

## How to get to it (user POV)

- Sidebar (phone width: `Toggle Sidebar` first, or `ControlOrMeta+b`) → `Open project` (the plus button in the navigator header) → dialog "Open project" → click folders in "Browse for a folder" → `Open repository`.
- In the desktop shell with remote computers added, `Open project` is a menu: choose `This computer`.

## Driving it with browser

Preconditions: [surface baseline](README.md).

The folder dialog opens at project home (`$REPO/..`).

### Setup

Two repositories beside the sample, each with one commit:

```sh
for name in selected unselected; do
  git init -q -b main "$REPO/../$name"
  printf '# %s\n' "$name" > "$REPO/../$name/README.md"
  git -C "$REPO/../$name" add README.md
  git -C "$REPO/../$name" -c user.name=Verify -c user.email=verify@example.invalid commit -q -m "Initial commit"
done
```

`projects-open-folder.test.tsx` opens one repository beside another and checks that only the opened one is registered. Not in the test:

1. Before opening anything, the navigator lists only "repository", and the dialog has no region that offers repositories found on this machine.
2. After opening "selected", navigate to `/`: the project headers list exactly "repository" and "selected".

### Observable proof

Reload inventory: sample and selected are registered; unselected stays absent despite its disk repository.

## Gotchas

- Registration persists and changes default workspace selection; remove selected through its labelled Project actions menu → Remove from Porcelain, or reset.
- Use unique folder names: home/repository/state/web already exist in the fixture home.

With a second computer configured, verify the plus menu opens above the workspace, can be dismissed with Escape or an outside click, and opens the appropriate folder chooser when a computer is selected. The single-computer plus opens the local chooser directly.
