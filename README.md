# Piano notes

A web app that teaches piano students (age 6 and up) to recognise notes, the way typing software teaches keys.
The app shows a note, the student plays it, and the key lights up green when it is right.

A note can be shown in three ways, mixed together so that recognising it becomes automatic:

| Cue | What the student sees |
| --- | --- |
| Colour | do is red, then the rainbow: orange, yellow, green, light blue, dark blue, violet |
| Letter | C, D, E, F, G, A, B |
| Sheet music | the note on a treble or bass staff |

**Status: prototype.** New in this version: homework, results that come back by link, one suggested next step for each
student, and a backup copy. It has been tested in a browser on a computer, with simulated pianos and real piano
recordings. It has not yet been tested with a real piano, phone or tablet.

## Put it on the web

The app is only files, so GitHub can host it for free. In the repository, open **Settings > Pages**, choose
**Deploy from a branch**, then the branch and the folder `/ (root)`, and save. The address is then
`https://<your GitHub name>.github.io/piano-notes/`. Students and scores are not sent there: they stay in the browser.

## Try it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

```
npm start      # then open http://localhost:8080
npm test       # runs the automated tests
```

Opening `index.html` by double-clicking does not work: browsers only load this kind of code, the microphone and
MIDI from a web address.

## Connecting a piano

| Way | Works in | Good to know |
| --- | --- | --- |
| Touch the screen | every browser | the letter keys A S D F G H J K on a computer work too |
| Cable (USB) | Chrome and Edge on Android, Windows and Mac | the most reliable. On a Yamaha Arius, use the socket named USB TO HOST |
| Bluetooth | Chrome and Edge on Android, Windows and Mac | pick the name that ends in "MIDI". Close Smart Pianist first |
| Microphone | every modern browser, also iPhone and iPad | for acoustic pianos. One note at a time, in a quiet room |

## The lesson circle

Homework connects one lesson with the next. This is what the teacher taps. The Mongolian button stands in brackets.

1. **In the lesson**, open the student. "Next step" (Дараагийн алхам) says in one sentence what to practise.
2. Tap "Give as homework" (Даалгавар болгох), then "Give homework" (Даалгавар өгөх). Notes and days are chosen already.
3. **For home**, tap "Send home" (Гэрт нь илгээх) and send the link to the family. They open it and tap "Start" (Эхлэх).
4. Three finished rounds on one day earn a sun. Before the next lesson the child taps "For my teacher" (Багшдаа илгээх)
   and shows that page, or sends its link to you.
5. **Before the next lesson**, open that link, enter your PIN and tap "Add" (Нэмэх). "Since the last lesson" now shows the
   practice, and "Next step" starts the circle again.

Forgot to send before new homework came? The next results link carries the rounds of the eight days before the homework too,
and your device skips what it has already.

No suggestion on the page? "Give homework" is always there: choose a level or a few notes, and 3, 4 or 5 days. When
everybody plays on the teacher's device, nothing has to be sent: the rounds are there already.

**The link carries the data**, because there is no account and no database. It holds a random number for the student, and
either the homework (with the animal, the open level and the colour setting) or the results. It never holds a name, a PIN
or the secret pictures. Everything stands behind the `#` of the address, and browsers do not send that part to the web
server. But whoever has the link can read it and could change it, so results show practice. They are not a test.

## Backup copy

On the class page, "Save a copy" (Хуулбар хадгалах) makes one file with all students and scores. "Open a copy" (Хуулбар
нээх) brings them back, also on another device or after a forgotten PIN. It replaces everything there and does not mix
the two. The file holds children's names, so keep it private and never put it into this repository.

## How the code fits together

The one idea to remember: **inside the app a note is just a number.** Middle C is 60, C sharp is 61, D is 62.
A digital piano sends these numbers. The microphone code works them out from sound. Colours, letters and sheet
music are only different ways of showing the same number.

```
 piano, microphone, screen          game                       screen
 js/input/   --- "60 was played" -->  js/game/round.js  --- "right!" -->  js/screens/practice.js
                                         |
                                         v
                                  js/store/store.js   saves the round
```

| Folder | What is in it | A good first file to read |
| --- | --- | --- |
| `js/music` | what a note is: names, colours, place on the staff | `notes.js` |
| `js/game` | the rules: levels, questions, points, homework, statistics, the next step | `levels.js`, then `round.js` |
| `js/input` | hearing the piano: cable, Bluetooth, microphone | `midi.js`, then `input.js` |
| `js/ui` | things you can see and reuse: keys, staff, animals, suns | `dom.js`, then `piano.js` |
| `js/screens` | one file for each screen, and the pages of the teacher in `teacher/` | `scoreboard.js`, then `practice.js` |
| `js/store` | saving students and scores, and the backup copy | `store.js` |
| `js/share` | writing homework and results into a link, and reading them again | `letter.js` |
| `js/strings` | the words on the screens, one folder per language: `mn` and `en` | `mn/student.js`, then `language.js` |
| `css` | how it looks: colours in one file, then one file for each side of the app | `theme.css` |
| `tests` | what must stay true. `walkthrough.mjs` plays the whole app in a real browser | `homework.test.js` |

Three easy experiments:

1. **Change a colour.** In `js/music/notes.js`, change the `hex` of a note. The cards, key stickers and noteheads all follow.
2. **Change a level.** In `js/game/levels.js`, in the row of level 1, change `questions` to 12 or `pace` to 7.
3. **Change a word.** In `js/strings/mn/` for Mongolian, in `js/strings/en/` for English.

`hex` is a colour written as a code, for example `#e5322d`. After each change, reload the page and run `npm test`. A test
that fails is not always a mistake of yours: some tests write down how a level is meant to be. Read its name first.

## Languages

The app starts in Mongolian. The button at the bottom of the first screen switches to English and back, and the device
remembers the choice. The notes themselves keep their Western letters (C D E F G A B) in both languages.

Every sentence exists twice, in `js/strings/mn/` and `js/strings/en/`, under the same name. If one is missing, `npm test`
says which. To add a third language, copy the folder `en`, translate its three files, and add the language in
`language.js`, `student.js`, `teacher.js` and `names.js`.

## Known limits

- **Each device keeps its own data.** Students and scores are saved in the browser they play in. Clearing the browser's
  data deletes them, so the teacher should save a backup copy now and then. Between devices only links and copies carry
  data. Doing that by itself would need an online database. `js/store/store.js` was written so that one can replace it.
- **The teacher sees home practice only after the results link.** Until then the teacher's device knows nothing. It
  waits a week after the homework was sent and then reminds the teacher. A link carries the newest 40 rounds at most.
- **A backup copy is only as new as the day it was saved.** The app reminds the teacher after 14 days, but it never saves a
  file by itself. It also cannot see whether the file was really kept.
- **A link opened inside a chat app may stay there.** Some chat apps open links in their own small browser, which keeps
  its own data. Then the child should always open the app the same way, or open the link in the normal browser at once.
- **Links between real phones are not tested yet.** They were tested between two separate browsers on one computer.
  A link with 40 rounds has up to 5,700 characters, and some ways to send a message may cut it off. The app notices that.
- **The teacher PIN is only a children's lock.** It is not real security, and a forgotten PIN cannot be reset without
  deleting the data. A backup copy brings the students back.
- **The numbers are sensible defaults, not research results.** Three rounds make a practice day (`js/game/homework.js`),
  homework starts with 4 days (`js/screens/teacher/homework.js`), and two stars need 70 percent (`js/game/round.js`).
  The limits for the next step stand at the top of `js/game/advice.js`. Your students may show you better ones.
- **The microphone hears single notes.** Two keys at once, a noisy room or people talking lead to missed or wrong notes.
- **Colour cues are hard for colour-blind students.** From level 6 on there are none, and the teacher can
  switch the colours off for one student.
- **The Mongolian words were written with generative AI.** A teacher who speaks Mongolian should read them once.

## Credits

Fonts, music symbols and piano recordings by others are listed in [licences/CREDITS.md](licences/CREDITS.md).

---

**Generative AI disclaimer:** the code, drawings and documentation in this project were produced with the help of
generative AI and may contain mistakes. A person should review them before they are used with students.

**Information classification: Public.** This repository is public, so everyone can read everything in it. It contains no
student or company data, and none should ever be added: no names, scores, passwords or keys.
