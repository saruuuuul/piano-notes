# Piano notes

A web app that teaches piano students (age 6 and up) to recognise notes, the way typing software teaches keys.
The app shows a note, the student plays it, and the key lights up green when it is right.

A note can be shown in three ways, mixed together so that recognising it becomes automatic:

| Cue | What the student sees |
| --- | --- |
| Colour | do is red, then the rainbow: orange, yellow, green, light blue, dark blue, violet |
| Letter | C, D, E, F, G, A, B |
| Sheet music | the note on a treble or bass staff |

**Status: first prototype.** It has been tested in a browser on a computer with simulated pianos and real piano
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
| `js/game` | the rules: levels, questions, points, statistics | `levels.js`, then `round.js` |
| `js/input` | hearing the piano: cable, Bluetooth, microphone | `midi.js`, then `input.js` |
| `js/ui` | things you can see and reuse: keys, staff, animals | `dom.js`, then `piano.js` |
| `js/screens` | one file for each screen | `scoreboard.js`, then `practice.js` |
| `js/store` | saving students and scores | `store.js` |
| `js/strings` | the words on the screens, one folder per language: `mn` and `en` | `mn/student.js`, then `language.js` |

Three easy experiments:

1. **Change a colour.** In `js/music/notes.js`, change the `hex` of a note. The cards, key stickers and noteheads all follow.
2. **Change a level.** In `js/game/levels.js`, change `questions` or `pace` in one row.
3. **Change a word.** In `js/strings/mn/` for Mongolian, in `js/strings/en/` for English.

`hex` is a colour written as a code, for example `#e5322d`. After each change, reload the page and run `npm test`.

## Languages

The app starts in Mongolian. The button at the bottom of the first screen switches to English and back, and the device
remembers the choice. The notes themselves keep their Western letters (C D E F G A B) in both languages.

Every sentence exists twice, in `js/strings/mn/` and `js/strings/en/`, under the same name. If one is missing, `npm test`
says which. To add a third language, copy the folder `en`, translate its three files, and add the language in
`language.js`, `student.js`, `teacher.js` and `names.js`.

## Known limits

- **One device only.** Students and scores are saved in the browser of the device they play on. Clearing the browser's
  data deletes them, and there is no backup yet. Sharing them between teacher and students needs an online database.
  `js/store/store.js` was written so that it can be replaced by one.
- **The teacher PIN is only a children's lock.** It is not real security, and a forgotten PIN cannot be reset without
  deleting the data.
- **The microphone hears single notes.** Two keys at once, a noisy room or people talking lead to missed or wrong notes.
- **Colour cues are hard for colour-blind students.** From level 6 on there are none.
- **The Mongolian words were written with generative AI.** A teacher who speaks Mongolian should read them once.

## Credits

Fonts, music symbols and piano recordings by others are listed in [licences/CREDITS.md](licences/CREDITS.md).

---

**Generative AI disclaimer:** the code, drawings and documentation in this project were produced with the help of
generative AI and may contain mistakes. A person should review them before they are used with students.

**Information classification: Public.** This repository is public, so everyone can read everything in it. It contains no
student or company data, and none should ever be added: no names, scores, passwords or keys.
