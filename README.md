# Pokémon Sprites

> The Smogon / Pokémon Showdown! sprite repository.

This repository holds the sprites, under `src/`. [`src/README.md`](src/README.md) says how the files are named and what each directory holds.

Nothing here builds or publishes them. smogon.com fetches this repository and builds the sprites it serves from `src/`, so a sprite added here is on the site after its next sync.

## Tools

`tools/trim` crops a sprite to its drawing, keeping the drawing's displacement from the centre of the picture. Run it on a sprite before committing it. It needs [node.js](https://nodejs.org) >= 24 and [ImageMagick](http://www.imagemagick.org/) >= 7.

```
$ node tools/trim/index.ts <files...>           # crop in place
$ node tools/trim/index.ts --check <files...>   # change nothing; exit 1 if a file needs cropping
```

`-v` prints each file's size and padding, and `-f` crops a file again even when it looks cropped.

`tools/spritecollab` keeps the PMD sprites up to date with [SpriteCollab](https://github.com/PMDCollab/SpriteCollab). It refreshes `spritecollab_credit_names.txt`, then downloads every regular and shiny portrait (of forms supported in this repo) that aren't already in `src/pmd` into `.cache/pmd-new/`, for review and optimization as necessary. It needs node.js >= 24.

```
$ node tools/spritecollab/index.ts              # update credits, dump missing sprites
$ node tools/spritecollab/index.ts --dry-run    # write nothing, list what would be changed
```

## License

All code in this repository is licensed under the [MIT License](https://opensource.org/licenses/MIT).

The sprites themselves are property of Nintendo / Game Freak / The Pokémon Company, though Black & White sprites for Pokémon from later generations were created by artists in the community. The license for these community-created sprites is still being determined and may change in the future, but in the meantime please talk to use first before using them.

The PMD sprites are from [SpriteCollab](https://sprites.pmdcollab.org/). The exact list of contributors can be found in `spritecollab_credit_names.txt` of this repository.
