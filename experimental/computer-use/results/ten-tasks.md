# Ten everyday tasks

Run on 1 January 2027 in a virtual Mac (macOS 26.6, 4 cores, 4 GB), with the plugin as it is committed. The programs are not new: an agent wrote them
the same morning for the same tool inside Localix Code, and they were given again, one call after another, to this plugin. So it measures that
the tool does here what it did there, and not how well a model uses it. Every question was answered yes by a script, within half a second.

| # | The task | Before, in Localix Code | This plugin |
| --- | --- | --- | --- |
| 1 | Switch the Mac to the dark look | 0.4 s | 1.4 s |
| 2 | Send a message to one of two people called Anna, asked first | 3.2 s | 3.4 s |
| 3 | Who has written and was not read yet, and what | 1.9 s | 1.9 s |
| 4 | Fill in an order form of ten fields and place the order, asked first | 4.6 s | 4.2 s |
| 5 | Rename eight files in order (two calls) | 0.3 s | 0.4 s |
| 6 | Add a line to a note | 0.6 s | 1.8 s |
| 7 | Mark a reminder as done, and tell what is left | 0.7 s | 1.2 s |
| 8 | Have the menu bar's clock show seconds (two calls) | 4.4 s | 5.9 s |
| 9 | 1234 × 5678 by the Calculator | 2.2 s | 2.3 s |
| 10 | Export a letter as a PDF beside it | 3.8 s | 4.6 s |
| | **All, 12 calls** | **22.2 s**, 1 error | **27.1 s**, no error |

One run is shown; another, on the build before, came to 26.2 s. The apps were closed before each, so their own start is in the figures of this plugin. What each task came to was read from
the Mac itself by a script: the web pages' own log, the files, the notes and the settings; the answers of 3 and 9 were read by hand.

Beside it, in the same virtual Mac: a first call that starts the helper takes 0.2 s and later ones 1 ms to get there; a helper at rest holds 54 MB and no
processor time; the app is 3.9 MB for both kinds of Mac.
