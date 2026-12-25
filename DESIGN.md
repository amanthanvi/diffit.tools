---
name: diffit
description: A grey tool in which the only colour is the difference.
colors:
  paper: '#ffffff'
  paper-dark: '#181818'
  chrome: '#f5f5f5'
  chrome-dark: '#212121'
  edge: '#e0e0e0'
  edge-dark: '#363636'
  ink: '#1b1b1b'
  ink-dark: '#e6e6e6'
  ink-2: '#5c5c5c'
  ink-2-dark: '#a8a8a8'
  removed: '#fdeeec'
  removed-dark: '#36211f'
  removed-word: '#f8c4be'
  removed-word-dark: '#7d362f'
  removed-ink: '#b3261e'
  removed-ink-dark: '#f28b80'
  added: '#e5f6ed'
  added-dark: '#182e24'
  added-word: '#a6e0c3'
  added-word-dark: '#1f6847'
  added-ink: '#0a7347'
  added-ink-dark: '#56c795'
typography:
  interface:
    fontFamily: 'system-ui, sans-serif'
    fontSize: '13px'
    lineHeight: '20px'
  text:
    fontFamily: "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace"
    fontSize: '13px'
    lineHeight: '20px'
rounded:
  control: '6px'
  menu: '10px'
---

# Design

`src/style.css` holds every value. This file explains the choices.

## Overview

The page is two texts and a thin bar. The text takes all the space that is left,
and the page itself never scrolls.

## Colors

**Colour means a difference.** Red is what the original had, green is what the
changed text has, and the interface is neutral grey. Focus rings, selected
controls and the marker on the current change are ink, because an accent colour
would compete with the answer.

Changed lines get a faint tint and changed words a stronger one. The text keeps
its own colour on both, so it stays as readable as the lines around it. Syntax
colours avoid red and green, and give way to ink inside a changed word.

Search matches are yellow. They appear only during a search.

## Typography

The visitor's own system fonts, for the interface and for the text. They need no
download, never swap while someone reads, and are the ones that person already
reads code in. The interface has one size. Weight marks the two headings.

## Layout

Side by side, matching lines share a height. A tinted band runs from a removed
line, through the channel between the panes, to the line that replaced it. The
channel also holds the arrows that copy a change across. Where one side has no
line, the space is a flat grey.

Below 1180px, the buttons in the bar lose their words. Below 760px, two columns
would be too narrow to read, so the page has three tabs: Original, Changed and
Difference.

## Elevation & Depth

Everything lies flat except menus and messages, which float and close by
themselves. There are no dialogs.

## Motion

None. Results appear in the frame they are ready.

## Words

Sentence case and plain verbs. A control says what it does, and keeps the same
name everywhere. A message says what happened, and what to do about it if there
is something to do.
