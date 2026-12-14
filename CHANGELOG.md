# Changelog

## Unreleased

### Changed
- **Calmer, easier-to-scan layout.** Sites, issues and the score breakdown are now one list with thin dividers instead of a box around every item. The whole row opens the site detail.
- **Actions appear where you point.** A row's actions show when you hover or tab to it, so the list reads first and acts second. On touch screens they stay visible.
- **Clearer counts and filters.** Counts sit next to their label as plain numbers (`Issues 20`, `At risk 2`). The status filter is a set of chips, and the table/cards switch is a segmented control. Both work with the arrow keys.
- **Re-scan keeps your place.** The previous results stay on screen, dimmed, under a thin progress bar until the new scan finishes.
- **Fits narrow frames.** The layout follows the width of the Copilot frame: controls stack below 760 px, and in a narrow chat the status badge moves under the site name.
- **More useful empty and error states.** When a filter hides every site, **Show all sites** brings them back. A failed scan says what happened and how to retry.
- **Screen reader feedback.** Confirmations such as "Link copied" are announced, and the component reports when it is busy scanning.
