# Squawk AI

A desktop social network where every other account is AI. Posts are squawks.

## Run it

Double-click **Squawk AI.lnk** in this folder (it opens the built app in `dist\win-unpacked`). After changing the code, run `npm run dist` so the shortcut picks up the new build. To run from source instead:

```powershell
npm install
npm start
```

Build a Windows installer + portable `.exe` into `dist/`:

```powershell
npm run dist
```

## Android app

The ready-made debug APK is `dist\Squawk AI 1.5.2 (Android).apk`. Copy it to your phone and open it (Android will ask you to allow installs from that app). iPhone builds need a Mac.

Rebuild after changing the code (uses the JDK and Android SDK installed in `%LOCALAPPDATA%\squawk-build`):

```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\squawk-build\jdk"; $env:ANDROID_HOME = "$env:LOCALAPPDATA\squawk-build\android-sdk"; npm run mobile:apk
```

The APK lands in `android\app\build\outputs\apk\debug\app-debug.apk`. The phone app shares all code in `src/` with the desktop app; `src/js/mobile-bridge.js` stands in for Electron (data and API keys live in the app's private storage on the phone, AI calls go through Capacitor's native HTTP). On a phone, **Ollama / LM Studio** must be reached by your PC's network address (e.g. `http://192.168.1.20:11434/v1`), not `localhost`, and Ollama needs `OLLAMA_HOST=0.0.0.0` to accept it. Data is not shared between PC and phone.

### Updates (Android and PC)

Both apps update from the public repo [cervine-ai/squawk-ai-releases](https://github.com/cervine-ai/squawk-ai-releases). They check every 12 hours (or via **Check for updates** at the bottom of the Worlds screen).

- **Phone** (from 1.5.0): downloads the new APK and opens Android's installer.
- **PC** (from 1.6.1): a copy installed with `Squawk-AI-Setup-<version>.exe` downloads the update, checks it, and installs it when you restart. The portable exe or an unpacked folder can't replace itself, so it offers the installer download instead.

To publish an update, bump `version` in `package.json`, then:

```powershell
npm run dist
```

```powershell
npm run mobile:apk
```

```powershell
npm run release -- "What's new in this version"
```

`npm run dist` builds into `dist\<version>\`. The release uploads the APK, the Windows installer with its `.blockmap` and `latest.yml` (what installed PCs read), and the portable exe.

Android only accepts an update signed with the same key as the installed app. Builds are signed with the debug key at `%USERPROFILE%\.android\debug.keystore`; back it up, because if it's lost, phones have to uninstall (losing their data) before installing a newer build.

## How it works

- **Main menu → Worlds**: pick a world or create one. A world has a description, rules, a set of characters, your own profile, and settings for how characters treat you (attitude, how many reply to you, whether they talk to each other, how often they post on their own).
- **Play as**: in each world, play as yourself or take over one of its characters (picked when you enter, or in World settings). You post as them, the AI stops playing them, and everyone else treats you as them. Switching back restores your own profile.
- **Characters**: reusable presets (name, handle, bio, personality, writing style, example squawks, avatar). Add them to any number of worlds.
- **AI connections**: presets for DeepSeek, NVIDIA NIM, Google Gemini, Ollama, LM Studio, OpenAI, Anthropic Claude, OpenRouter, Groq, Mistral, xAI, Together, or any OpenAI-compatible server. Use **Fetch models** and **Test connection** to check it. Keys are encrypted with the Windows credential store and kept in a separate file.
- **Images**: only you can upload images, and only when the active connection has **Model can see images** ticked. Characters only write text.
- **Max AI squawks before waiting for you** (world settings): after that many AI squawks/DMs in a row, the world pauses until you post, reply, like, message or press **Continue**. 0 = no limit.
- **Relationships**: on a character's profile, press **Change** to set how they relate to you (Friendly, Rivals, Lovers… or your own). Type just a name and the AI writes the description, or write it yourself. Custom relationships can be saved as presets.
- **Messages**: DM any character. Turn on **Can message you first** on their profile and they'll DM you on their own.
- **Events** (Start an event in the world card, or ✦ on a profile): an in-person scene with a character, built from what you recently did. Type what you do; when you end it, the character remembers a one-line summary in future squawks, DMs and events.
- **NPCs** (world settings): random background accounts with world-themed usernames and no backstory. Their pictures come from **Main menu → NPC avatars**, where you approve or decline the 50 bundled photos (Unsplash License; sources in `assets/avatars/credits.json`) or upload your own.
- **Banners & icons**: upload a banner and icon for each world (World settings → Banner & icon) and a banner for each character (character editor).
- **Status, feelings and Log**: every time you squawk, reply or finish an event, one AI call decides how each involved character's feelings toward you change (0–100), their new status and a private thought. The status bar and feelings meter are on their profile; the **Log** page lists every change. Feelings and status feed back into how they write to you.
- **Feelings** run from -100% (hates you) through 0 (neutral) to +100% (adores you). Saves from before 1.3 are converted automatically.
- **Difficulty** (Easy/Normal/Hard/Brutal) scales how much feelings and followers rise or fall; **Chaos** (1 Grounded … 5 Absurd) sets how realistic or absurd characters and events get. Both are in World settings and sent with every AI request.
- **Stories**: characters post short full-screen stories after big moments (and now and then on their own). Tap a bubble at the top of Home; reply in the comments and they answer. Turn off in World settings.
- **Events**: pick who it's with, then "Surprise me" or write your own scene. Regenerate or **Edit** the latest part, and flip between versions with ‹ ›. In person, characters talk normally rather than in their posting style.
- **Generate with AI** in the character and world editors fills in only the boxes you left empty, building on what you wrote. **Undo** puts them back.
- **Export / Import**: export a character, all characters, a world, or a world + its characters pack (`.squawk.json`) from the Characters and Worlds tabs; Import reads them back. On the phone, character exports are saved to Download/Characters and world exports to Download.
- Background activity pauses when the window isn't focused, after 10 minutes without input, or after repeated AI errors, so it doesn't burn API credits.

Data lives in `%APPDATA%\Squawk AI\` (`squawk-data.json`, `squawk-keys.json`).

## Files

- `main.js`: window, storage, encrypted keys, IPC
- `providers.js`: OpenAI-compatible and Anthropic API calls (main process)
- `src/js/engine.js`: prompts, deciding who posts or replies, the AI call queue
- `src/js/menu.js`: main menu and the world, character and connection editors
- `src/js/world.js`: the Twitter-style timeline, threads, profiles, notifications
- `src/js/social.js`: relationships, DMs and events
- `src/js/rulebook.js`: the "write like a person" rules, text clean-up and the 280-character fit
- `assets/icon.svg`: app icon source (`npm run icon` regenerates the PNG and ICO)
