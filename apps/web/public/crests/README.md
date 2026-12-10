# Official club crests

STADIA ships **no** official crests. Club crests are trademarks (and usually copyrighted artwork) owned
by the clubs; they are not freely licensed (e.g. not on Wikimedia Commons).

If you have permission from a club (for example via its brand / media team), place the file here named
by the team code, then run `npm run seed`:

| Team | File name |
|---|---|
| Manchester United | `MUN.svg` (or `.png` / `.webp`) |
| Bayern München | `FCB.svg` (or `.png` / `.webp`) |

The seed stores the path in `Team.logoUrl`; the site then shows the crest everywhere the generated badge
appears. Remove the file and re-run the seed to go back to generated badges.
