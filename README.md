# Micro Project - Get a Recipe

Tell it what's in your kitchen and it finds something to cook.

**Try it:** https://get-a-recipe.pages.dev

## What it does

- **Cook with what you have.** Add ingredients and see recipes ranked by how many you already have, with the missing ones listed.
- **Search** about 700 recipes by dish, ingredient, kind of food, cuisine or diet.
- **Cook mode.** One large step at a time, with timers taken from the text. The screen stays on where the browser allows it.
- **Weekly plan and shopping list.** Plan the week, then get one list with matching amounts added up.
- **Made for phones too.** Swipe between steps, use it sideways, or add it to your home screen.
- **Import by link.** Paste a link to a recipe page and it joins your saved recipes. Some sites don't allow it.

There are no accounts. Everything you save stays in your browser.

## Run it

Needs Node 22.18 or newer.

```sh
npm install
npm run catalog     # downloads about 700 recipes, takes about 2 minutes
npm run build
npm run preview     # http://127.0.0.1:8788, with importing
```

While editing, use `npm run dev` (http://127.0.0.1:5210). Importing needs `npm run preview` running as well.

## Check it

```sh
npm test            # logic; needs the recipes downloaded
npm run test:e2e    # browser: desktop, Android and iPhone engines. Needs a build, Google Chrome and `npx playwright install webkit`
```

## How it's built

A static site in TypeScript and Preact, built with Vite and made for Cloudflare Pages.

| Where | What |
|---|---|
| `src/lib` | Matching, search, steps, shopping list and saved data, without any page code |
| `src/views` | One file per page |
| `functions/api/import.ts` | Reads one recipe page. It follows robots.txt and refuses private addresses |
| `public/data` | The recipes, made by `npm run catalog`. Not in this repository |

## Credits

The recipes come from the [Wikibooks Cookbook](https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents), written by its
contributors and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This project reformats them,
and its versions are under the same license. The photos are from Wikimedia Commons, each with its own author and license.
Every recipe page links to its source and names the photographer, and `/credits` lists them all. The build leaves out any
photo that isn't public domain, CC0, CC BY or CC BY-SA.

The font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (SIL Open Font License) and the pages are
drawn with [Preact](https://preactjs.com) (MIT). Their licenses are in `public/licenses.txt`.

The first version, a 2021 student project in Flask and Beautiful Soup, is kept under the git tag `v1-flask`.
