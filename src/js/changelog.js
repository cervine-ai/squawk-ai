// The update log: what changed in each version, newest first.
// The first entry must be the version in package.json: the release script checks that and
// uses it as the release notes, and the app shows it once after updating.

const CHANGELOG = [
  { v: '1.16.1', date: '2026-12-04', title: 'Bug fixes', items: [
    'Replies to your own squawks no longer use up the AI squawks the world makes while waiting for you, so other characters keep posting to the feed.',
    'When the world is waiting for you, the home feed says so, with a way to let it keep going. On phones this was hidden in the menu, so the feed just went quiet.',
    'Stories by the character you play are no longer credited to your own profile after switching in World settings.',
    'Undo no longer switches you back to who you played before.',
    'A waiting choice card about a character goes away when you start playing as that character, instead of having them offer something to themselves.',
  ] },
  { v: '1.16.0', date: '2026-12-02', title: 'Undo in the character editor', items: [
    'The character editor has an Undo button in its top-right corner. It takes back your changes one step at a time: typing, pictures and colors, checkboxes and AI-written text.',
  ] },
  { v: '1.15.0', date: '2026-12-02', title: 'Update log', items: [
    'An update log: "What\'s new" on the main menu lists every version and what changed in it.',
    'After an update, Squawk AI shows what\'s new once.',
  ] },
  { v: '1.14.0', date: '2026-12-02', title: 'Continue on another device', items: [
    'World settings has "Save world with memories": one file with the whole world and everything every character remembers (squawks, DMs, events and quests, feelings, relationships, the log, stats, the Squawk Times).',
    'Open the file with Import on the main menu on another device to pick up the story where you left off.',
  ] },
  { v: '1.13.0', date: '2026-12-02', title: 'Themes and AI writing help', items: [
    '20 themes behind the new Theme button, some with moving backgrounds (clouds, rain, snow, fireflies, stars…).',
    'Each character you play remembers its own theme.',
    'Relationship actions ask how you do it, and the character reacts to your own words.',
    'Every box in the character editor has its own "Generate with AI" button, which turns into "Rephrase with AI" once the box has text.',
  ] },
  { v: '1.12.0', date: '2026-12-02', title: 'Squawks follow their author', items: [
    'Squawks written by a character, by the AI or by you while playing them, all count as that character\'s when you switch who you play.',
  ] },
  { v: '1.11.0', date: '2026-11-30', title: 'Stats, group quests and quest endings', items: [
    'Character profiles show their stats.',
    'Events and quests can have several characters, and you can bring more in partway through.',
    'A quest whose story ends with [QUEST DONE] or [QUEST COMPLETE] is marked finished instead of abandoned.',
  ] },
  { v: '1.10.0', date: '2026-11-30', title: 'Pick a start date', items: [
    'A world can start on any date you choose. Dates in the app follow it; the story only uses it if the world description mentions it.',
  ] },
  { v: '1.9.0', date: '2026-11-30', title: 'Shared DMs between characters', items: [
    'Switching characters keeps your DMs: the same conversations, seen from the side of whoever you play now.',
    'The log is shared by every character you play.',
  ] },
  { v: '1.8.1', date: '2026-11-30', title: 'Grouped notifications', items: [
    'Likes and resquawks are grouped per squawk: "Edgar and 3 others liked your post".',
  ] },
  { v: '1.8.0', date: '2026-11-30', title: 'Undo and naps', items: [
    'An Undo button takes back your most recent action.',
    'Take a nap to skip to the next day; characters squawk while you sleep.',
    'The Squawk Times and long popups scroll properly on phones.',
  ] },
  { v: '1.7.0', date: '2026-11-30', title: 'Quests from DMs', items: [
    'A quest button in DMs turns what you were talking about into a quest with that character.',
    'DMs show up in the log.',
    'On phones, Enter in "What do you do?" adds a line instead of sending.',
  ] },
  { v: '1.6.2', date: '2026-11-29', title: 'Installer shortcut', items: [
    'The PC installer also updates an existing Squawk AI shortcut.',
  ] },
  { v: '1.6.1', date: '2026-11-29', title: 'PC updates', items: [
    'The PC app checks for updates and installs them itself.',
  ] },
  { v: '1.6.0', date: '2026-11-29', title: 'Life sim', items: [
    'Stats (Happiness, Health, Smarts, Looks, Clout) and traits that every character knows about.',
    'A Life page with activities, choice cards, achievements and the Squawk Times, a daily AI newspaper.',
    'One-tap relationship actions: compliment, hang out, gift, ask out, insult, feud, apologize.',
    'Fame: viral squawks, getting verified, getting cancelled and making a comeback.',
  ] },
  { v: '1.5.2', date: '2026-11-29', title: 'Edit events', items: [
    'Edit the latest narration of an event; the story continues from your text.',
    'Generate with AI only fills empty boxes and can be undone.',
  ] },
  { v: '1.5.1', date: '2026-11-29', title: 'Phone exports', items: [
    'Exported characters go to Download/Characters on phones; world exports save properly.',
    'Dark status and navigation bars on Android.',
  ] },
  { v: '1.5.0', date: '2026-11-29', title: 'Phone updates', items: [
    'The Android app checks for updates and installs them.',
    'The Android back button works.',
  ] },
  { v: '1.4.1', date: '2026-11-29', title: 'Exports on phones', items: [
    'Exports on phones save to Downloads and tell you where.',
  ] },
  { v: '1.4.0', date: '2026-11-29', title: 'Play as a character', items: [
    'Play as one of a world\'s characters instead of yourself, and switch back any time.',
  ] },
  { v: '1.3.2', date: '2026-11-29', title: 'Newer Claude models', items: [
    'Requests to the newest Claude models work again.',
  ] },
  { v: '1.3.1', date: '2026-11-28', title: 'Squawk AI for PC and Android', items: [
    'Squawk AI runs on Windows and Android.',
  ] },
];

if (typeof module !== 'undefined') module.exports = CHANGELOG; // for scripts/release.js
