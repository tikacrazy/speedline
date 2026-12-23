<p align="center"><img src="docs/icon.png" width="112" alt="Speedline icon" /></p>

<h1 align="center">Speedline</h1>
<p align="center"><b>Play every video at your speed, on every site.</b><br/>A small Chrome extension, free and open source.</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇️ Download</b></a> ·
  <a href="https://tikacrazy.github.io/speedline/">🌐 Website</a> ·
  <a href="../../issues">🐛 Report a bug</a> ·
  <a href="../../issues">💡 Request a feature</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-4F46E5?style=flat-square" alt="version 1.0.0" />
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-1A73E8?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome, Manifest V3" />
  <img src="https://img.shields.io/badge/license-MIT-22C55E?style=flat-square" alt="MIT license" />
</p>

<p align="center"><img src="docs/screenshot.png" width="680" alt="Speedline popup next to a video showing 2×" /></p>

## Why Speedline?

Most sites start every video at 1×, and many go back to 1× each time a new video starts. Speedline sets the speed you want on every video and audio player, keeps it there, and remembers a different speed for each site if you like: lectures at 1.75×, YouTube at 1.5×, a podcast at 2×.

It is plain JavaScript with no dependencies, no tracking and no network requests.

## ✨ Features

- **Every site**: works on any `<video>` or `<audio>` player, also inside frames and shadow DOM.
- **Keeps your speed**: when a site resets the video to 1× (a new video, a new source, an ad break), Speedline puts your speed back. If you pick another speed in the site's own menu, that choice is kept.
- **Remembers each site**: a speed you choose on a site is used there next time. Turn it off to have one speed everywhere.
- **Keyboard shortcuts**: <kbd>S</kbd> slower, <kbd>D</kbd> faster, <kbd>R</kbd> 1× and back, <kbd>Z</kbd> back 10 s, <kbd>X</kbd> forward 10 s. They never fire while you type, and you can change every key.
- **Speed on the video**: a small label shows the new speed for a moment when it changes.
- **Next short video at the end**: Facebook Reels and YouTube Shorts move on instead of looping the same video, and pause after 10 videos or 30 minutes (change the limits or turn it off in Options).
- **Volume above 100%**: up to 300% for quiet videos, per site, from the popup or with <kbd>Q</kbd> / <kbd>W</kbd>.
- **Time saved**: the popup shows how much time watching faster saved you today and in total. It stays on your computer.
- **New version notice**: the popup tells you when a new release is out (can be turned off).
- **Post date on Facebook Reels**: the Reels viewer hides when a reel was posted; Speedline shows it above the video (can be turned off).
- **Turn it off per site**, from the popup or the options page.
- **Speed on the toolbar icon** for the tab you're looking at.
- **7 languages**: English, Vietnamese, Spanish, French, German, Japanese and Simplified Chinese, following Chrome's language.

## 🚀 Installation

Speedline isn't in the Chrome Web Store, so it is installed as an unpacked extension:

1. Download `Speedline-x.y.z.zip` from the [latest release](../../releases/latest) and unzip it. Keep the folder somewhere it will stay, for example in Documents.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Pin Speedline from the puzzle-piece menu so its icon shows the speed.

Pages that were already open need a reload before Speedline works on them.

It also works in other Chromium browsers such as Edge, Brave, Arc, Vivaldi and Opera, through their own extensions page.

**Updating**: download the new zip, replace the folder's contents, then click the reload arrow on Speedline's card in `chrome://extensions`. Your settings are kept.

## 🧭 Usage

- Click the **toolbar icon** to set the speed for the current site, pick a preset, go back to the default speed or turn Speedline off on that site.
- Use the **keyboard** while a video is on screen. The shortcuts act on the biggest video that is playing.
- Right-click the icon and choose **Options** for the default speed, shortcut keys, step size, skip length, remembered sites and turned-off sites.

## 🔒 Privacy and permissions

Speedline collects nothing. Its only network request: at most every 12 hours, when you open the popup, it asks GitHub for the latest version number (`api.github.com/repos/tikacrazy/speedline/releases/latest`). Nothing about you is sent, and it can be turned off in Options. The time-saved figures stay in `chrome.storage.local` on your computer. Settings are stored with `chrome.storage.sync`, so Chrome may sync them between your own browsers.

On facebook.com, a small script (`fb_dates.js`) reads the post dates of Reels from the data Facebook's own page has already loaded, to show them on the video. It only reads, sends nothing anywhere, and can be turned off in Options.

Chrome shows that it can "read and change all your data on all websites". That is because it has to find the video players on every site you visit. It only changes their speed and position and adds the small speed label; it reads nothing else from the page.

| Permission | Why |
|---|---|
| Access to all sites | To find video and audio players and set their speed |
| `storage` | To save your settings |
| `activeTab` | So the popup knows which site you're on when you click the icon |

## 🛠 Project structure

```
extension/            The extension itself (this folder is what you load in Chrome)
  manifest.json
  settings.js         Settings shared by every part
  content.js          Runs in each page: speed, shortcuts, speed label, next short video
  background.js       Speed on the toolbar icon
  popup.*             The toolbar popup
  options.*           The options page
  _locales/           Translations
scripts/              Checks and the release script
docs/                 The website
Makefile              make check / make dist
```

To work on it, load the `extension` folder with **Load unpacked** and click the reload arrow after each change. `make check` checks the code and the translations; `make dist` builds the zip.

## 🤝 Contributing

Bug reports, ideas and translations are welcome: please [open an issue](../../issues). If a site doesn't keep your speed, include its address.

## 🧠 How it was built

Speedline was designed and tested by me, with an AI assistant (Claude) writing much of the code.

Sister projects for macOS: [Taskline](https://github.com/tikacrazy/taskline), a Windows-style taskbar, [Menuline](https://github.com/tikacrazy/menuline), which hides menu bar icons, and [Crispline](https://github.com/tikacrazy/crispline), sharp HiDPI text and brightness control for external displays.

## ⭐ Support

If Speedline saves you time, a ⭐ on GitHub helps others find it.

## 📄 License

[MIT](LICENSE) © 2026 Tika Crazy

Chrome is a trademark of Google LLC. Facebook is a trademark of Meta Platforms, Inc. YouTube is a trademark of Google LLC. Speedline is not affiliated with them.
