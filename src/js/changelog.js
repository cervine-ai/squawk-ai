// The update log: what changed in each version, newest first.
// The first entry must be the version in package.json: the release script checks that and
// uses it as the release notes, and the app shows it once after updating.

const CHANGELOG = [
  { v: '1.27.1', date: '2026-12-08', title: 'The world waits', items: [
    'The world pauses while you\'re in an event: from setting one up to playing it out, nobody else posts, replies, messages you or moves their life along. It all picks up again when you close the event or it ends.',
  ] },
  { v: '1.27.0', date: '2026-12-08', title: 'Branches', items: [
    'Branch the story: World settings → Branches makes a copy of the world as it is now, so you can play out another version of what\'s happening while the original stays as it was.',
    'Pick which branch you play from the main menu: Branches sits next to Edit and Export on each world. You can branch from there too, or delete a branch you\'re done with.',
    'Events → Write my own has Enhance prose with AI: it turns what you wrote into a full scene setup, as long as a Surprise me one. Undo puts yours back.',
    'You can start an event in a world with no characters: you head out on your own.',
    'If every character in a world dies, you play as yourself, and Add characters (in Who\'s here, the You died sheet and the play-as picker) brings others in.',
  ] },
  { v: '1.26.0', date: '2026-12-05', title: 'Everyone grieves', items: [
    'Characters grieve too. When someone dies, everyone in the world who was close to them (friends, best friends, lovers, or just fond of them) has their happiness capped the same way yours is. Their profile shows it.',
    'Grieving characters let it show in what they squawk and say.',
    'Mourning with someone eases their grief as much as yours, and their happiness comes back as it lifts.',
    'Bring the dead back and everyone gets back the happiness grieving them took.',
  ] },
  { v: '1.25.0', date: '2026-12-05', title: 'Mourning', items: [
    'A new activity, Mourn, shows up in Life → Activities once someone in the world has died. Pick who to mourn, then mourn alone or with someone who misses them too.',
    'Mourning eases grief: the cap on your happiness goes up each time, more when you mourn with someone who was close to them, until you\'ve made peace with it. Meditating eases it a little too.',
  ] },
  { v: '1.24.0', date: '2026-12-05', title: 'Grief', items: [
    'Losing someone close hurts. When a character dies, your happiness can\'t go above a cap for as long as they\'re dead, and the closer you were, the lower it is: about 70% if they felt +20% about you, 60% at +50%, 50% at +80%, and lower still beyond that.',
    'What you were to each other counts too: friends cap it at 70% or lower, best friends at 60%, lovers at 50%.',
    'Your stats show the cap on the Happiness bar, with who you\'re grieving. Bring them back and it lifts.',
  ] },
  { v: '1.23.0', date: '2026-12-05', title: 'Delete unfinished events', items: [
    'Delete an event or quest you haven\'t finished: use the bin in its top bar, or next to it under Unfinished when you start a new event. It\'s gone as if it never happened, and anyone who died in it is alive again.',
    'When the character you play dies in an event or quest, it ends right there: it wraps up, everyone in it remembers what happened, and then you see the "You died" screen.',
  ] },
  { v: '1.22.0', date: '2026-12-05', title: 'Characters change world by world', items: [
    'Edit a character from inside a world (Edit character on their profile or a squawk) and the changes apply in that world only: a new bio, name, picture, personality or writing style there leaves them as they were everywhere else.',
    'What you don\'t change in a world still follows their own profile, which you edit from Main menu → Characters. That list says which worlds have their own version of them.',
    '"Use their own profile here" drops a world\'s changes. Saves and exports keep them.',
    'Write how a character has changed yourself: "How they\'ve changed" on their profile (Life) has an Add button, and × removes an entry. Everyone treats them that way from then on. The ones you write stay; the ones from their lives make way for newer ones.',
  ] },
  { v: '1.21.0', date: '2026-12-05', title: 'The Danger Zone', items: [
    'World settings has a Danger Zone at the bottom. It opens a page of risky things you can do to the world, each one asked about first and done right away.',
    'Mark a character as dead, with how they died if you like. It works even with character death off, and for the character you play (you go back to being yourself). Bring them back to life from the same page.',
    'Make everyone forget you: wipes what every character remembers about you.',
    'Clear the timeline and Delete world moved here from the bottom of World settings.',
  ] },
  { v: '1.20.0', date: '2026-12-05', title: 'Events on your own', items: [
    'Start an event with nobody: pick "Just me" when you start one. You head out on your own and meet strangers and locals the AI makes up, and none of the characters show up unless you bring them along with +.',
    'Surprise me builds a scene for you alone; Write my own plays out the scene you describe. Scenes on your own go in the log.',
    'Worlds without characters can have events now too.',
  ] },
  { v: '1.19.0', date: '2026-12-05', title: 'Relationships between anyone', items: [
    'With character death on, the character you play can die too: in an event or on a quest, or when their health runs out. You go back to being yourself, and can try to bring them back.',
    'Deaths in what happens in person (events, quests, Life actions, favors, places) are spotted by a careful AI check that reads the story. Fainting, passing out or "dying of laughter" never counts; only a real death does. It never checks squawks, DMs, group chats or live rooms. Rewrite or regenerate a narration and whoever died in the old one is alive again.',
    'World settings has "Who they are in this world" for each character: their job, standing or history in that world, so a character fits into every world they live in. Generate it with AI, or write your own. It shows on their profile.',
    'Edit the relationship between any two characters: on a profile under Life → Their relationships, or in Life → People. Give it a name, a description and how they feel about each other, or add a new one. Their lives keep changing how they feel, but not the name you gave it.',
    'Relationships with you belong to whoever you play: the one you set with a character while playing A stays between A and them, and playing C gives C its own.',
  ] },
  { v: '1.18.0', date: '2026-12-04', title: 'The Shop', items: [
    'A Shop in the left bar (in the menu on phones), with a green shop icon. It sells 15 things that fit the world, each with its price and what it does for your stats.',
    'The stock changes every day, or press "New stock". What you buy is listed under "Your stuff", and the characters know what you own.',
    'Go shopping is no longer one of the Life activities: the Shop replaces it.',
  ] },
  { v: '1.17.0', date: '2026-12-04', title: 'The characters have lives of their own', items: [
    'Money: you and every character have some, and you can see how much on profiles and in Life. Rename it to fit the world in World settings (Gold, Credits, Shells…). Go shopping costs money, "Work a shift" earns it, and "Give money" is a new action on profiles.',
    'Places: each world gets places where people hang out. Life → Places shows who is where right now; go there to meet them, or explore when nobody is around.',
    'Characters have relationships with each other (friends, rivals, couples…) that change over time. See them in Life → People and on each profile, and bring two people together or stir up trouble between them.',
    'Every character is secretly working toward something. Get close to them to find out what, then help or get in the way. Wins and failures make the news.',
    'Big events change people: a profile shows how a character has changed.',
    'Secrets: characters who trust you enough tell you a secret. Keep it, tell someone in private, or squawk it for everyone to see. They will remember.',
    'Favors: characters ask you for things with a deadline. Do it, betray them, say no or forget, and they remember which.',
    'Group chats: start one with two or more characters from Messages. They answer you and each other.',
    'Live rooms: start a room on a topic from Explore, or join one a character is hosting. They talk in real time and you can jump in.',
    'Memories: each character profile has a Memories tab with what they remember about you. Make them forget something with ×.',
    'Character death (optional, in World settings): characters can die in their own lives or on quests. With revives on, you can try to bring them back in ways that fit the world, for money or on a quest.',
    'The Go shopping button stands out, with a green shop icon.',
  ] },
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
