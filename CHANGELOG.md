# Changelog

All notable changes to Speedline are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.1] - 2026-12-23

### Fixed
- YouTube Shorts: the limit on the number of videos stopped at the start of the next video instead of the end, and on a slow connection a video could be skipped.
- After auto-next paused at its limit, a click or key now really goes on to the next video.
- YouTube Shorts in a background tab stayed on the ended video. YouTube can't change videos while its tab is hidden, so Speedline moves on as soon as you come back.

## [1.2.0] - 2026-12-23

### Added
- Facebook Reels and YouTube Shorts: moving on by itself pauses after 10 videos or 30 minutes of playing. Click or press a key to go on. Change the limits in Options, 0 means no limit.

### Changed
- The popup's speed buttons have a new look: 1.0× and 2.0× are big and stand out, the other speeds sit below them.

### Fixed
- Facebook Reels and YouTube Shorts also move on to the next video while their tab is in the background.

## [1.1.1] - 2026-12-15

### Fixed
- Facebook videos could freeze after dragging the progress bar: the picture showed but play did nothing. Facebook sets the speed to 0 while the bar is dragged, and Speedline kept that speed. A speed of 0 is now ignored.

## [1.1.0] - 2026-12-15

### Added
- Volume above 100% (up to 300%) for quiet videos, remembered per site. Set it in the popup or with Q / W.
- Time saved by watching faster, today and in total, in the popup and the options page. Kept on this computer only.
- The popup tells you when a new version is out. It asks GitHub for the latest version number at most every 12 hours; this can be turned off.

### Fixed
- No more "Extension context invalidated" errors in pages that were open while Speedline was reloaded or updated: the old copy now stops quietly until the page is reloaded.

## [1.0.0] - 2026-12-15

First public release. Compared with the private FB Video Speed builds it was made from, Speedline works on every site instead of only Facebook.

### Added
- Default speed for every `<video>` and `<audio>` on every site, also inside frames and shadow DOM.
- Speed put back when a site resets it to 1×; a speed picked in the site's own menu is kept.
- Speed remembered for each site (can be turned off).
- Keyboard shortcuts: S slower, D faster, R 1× and back, Z back 10 s, X forward 10 s. Keys, step and skip length can be changed.
- Speed label on the video when the speed changes.
- Next short video at the end on Facebook Reels and YouTube Shorts.
- Turn off on chosen sites.
- Facebook Reels show when they were posted (Facebook hides the date there). Can be turned off in Options.
- Live streams keep their normal speed (playing them faster only makes them stall); the shortcuts still work on them.
- The popup says when a page needs a reload before Speedline works on it.
- New popup and options page, in light and dark mode, with presets from 0.5× to 4×.
- English, Vietnamese, Spanish, French, German, Japanese and Simplified Chinese.
