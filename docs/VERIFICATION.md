# What was tested

Version 1.0.0, content pack `21-20261228-52ef3a2a`, on 28 and 29 December 2026: one Windows 10 PC, Chrome, Node 22.23.2.
The learner's voice in the tests was a recording, not a person at a microphone.

## Tested

| Area | Result |
|---|---|
| `pnpm typecheck`, `pnpm test` | no errors; 40 of 40 tests |
| Same results as the Android code | 4 scripted tutor conversations, grammar checks and pronunciation scores are equal on the JVM and in JavaScript |
| First start | front page (web only), films, level, vocabulary test, topics, reminder, program, level check, Journey; web and PC. Nothing is downloaded before "Start learning" |
| Journey | one item of every kind to its end, unit completed, award, rating window; also when the page is loaded again in the middle |
| Words | choosing new words, all kinds of exercises with right and wrong answers, repetition, results, collections, sorting, words widget |
| Grammar and tests | theory, exercises and speaking of a program, also left and continued; vocabulary, grammar and word speed tests, level check |
| Speaking | episodes in all practice modes and Loscar mode, pronunciation 89–100 % with native recordings, reading and guided chats, AI Speaking, Study Buddy |
| AI Speaking | hears, corrects ("go" → "went"), answers. First line on a new device after 5.5 s, later 0.6 s |
| Small screens | 30 pages at 320, 340 and 390 px and the practices at 390 px: nothing is cut off |
| Languages | 8 pages each in Japanese, Russian and Chinese |
| Backup | save, change something, restore: the old state is back |
| Offline | download (681 MB), then server off and browser restarted: all main pages, voices, scoring and AI Speaking work |
| Update of the site | an installed older version loads the new one in the background and shows it at the next start |
| PC program (packaged, not installed) | first start, every page, closing and opening, words widget, reminder with start in the background, icon in the notification area; allows the microphone, but not camera, screen, other windows or the internet |
| Connections | no request to any other server, web and PC |
| Former server version (28 December) | API starts with an empty MongoDB; registration, login and one AI chat work |

## Not tested

- running the installer itself, updating and removing (the program folder in it was tested)
- the look of the reminder's Windows notification: Windows shows it only for an installed program
- a real person with a real microphone, and noisy rooms
- Firefox, Safari, Edge, phones
- the sample configurations for nginx and IIS on real servers
- the Ubuntu scripts, the Linux packages and macOS
- a backup of the web or PC version restored in the Android app
- slow PCs with little memory

## Known limitations

- The installer is not signed: Windows shows a warning on other computers.
- In a browser the reminder needs an open page or, in Chrome and Edge, the installed app. The PC version has no such limit.
- Lessons with a video on YouTube are read aloud, because their videos are not in the offline content.
- 8,828 of the 8,860 words have no translation in the database, about 575 words have old level codes.
- Words sung or spoken over loud music are recognized badly (last line of episode 47).
- Speech recognition mishears some phrases even from clear recordings ("if you won the lottery" → "if you want a
  lottery"). Study Buddy then counts a correct answer as wrong.
