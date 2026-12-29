# Boston Unbuilt

Walk Back Bay, East Fenway, Fenway Park and Lansdowne Street, the Back Bay Fens, Northeastern, Mission Hill and the Charles River Esplanade in a desktop browser. Mapped streets, roof outlines and trees anchor the city. Procedural rules fill in details such as windows, storefronts and street furniture. Built with TypeScript, Three.js and WebGL2.

## Run it

You need Node.js 24 or newer, npm and a browser with WebGL2. The compiled map data is included.

```sh
npm ci
npm run dev
```

Open <http://localhost:5173>, or the URL Vite prints if that port is busy.

### Generation viewer

With the dev server running, open <http://localhost:5173/tests/generation/>, using the port Vite printed. This top-down map shows everything the generator placed, with layer toggles and fixtures it could not place. Drag to pan, scroll to zoom and click to inspect. The URL keeps your view. It is not part of the production build.

### Production site

```sh
npm run build
npm run preview
```

Open <http://localhost:4173>. The build is written to `dist/`, which Git ignores. Opening `dist/index.html` directly as a file will not work because the app loads its assets over HTTP. Rebuild after changing code or data.

To host it, serve `dist/` at the site root. [vercel.json](vercel.json) has the Vercel settings. No server code or API keys are needed.

## Controls

| Control                         | Action                             |
| ------------------------------- | ---------------------------------- |
| **WASD**, with **Shift** to run | Walk                               |
| **Click the scene**             | Look with the mouse                |
| **M**                           | Open or close the map and search   |
| **Click the map**               | Move there                         |
| **Drag**, **scroll**, **+ / -** | Pan and zoom the map               |
| **0** / **T** with the map open | Fit the map / toggle transit lines |
| **T**                           | Show or hide the time slider       |
| **[** / **]**                   | Step time by 15 minutes            |
| **B**                           | Toggle sound                       |
| **F**                           | Show or hide the framerate         |
| **Escape**                      | Release the mouse or close a panel |

The walk starts on Newbury Street at 16:55. Try searching for **Copley Square**, **Sweeney Field** or **150 Newbury St**.

## Develop

| Command                | Purpose                                                              |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run check`        | Formatting, types, lint and tests. Needs Python 3                    |
| `npm run test:shaders` | Compile and render shaders. Needs Chrome and `glslangValidator`      |
| `npm run survey`       | Geographic audit and walking views in `target/survey/`. Needs Chrome |
| `npm run audit:city`   | Geographic audit only                                                |
| `npm run size`         | Production payload by file type. Run after a build                   |

Set `CHROME_PATH` or `GLSLANG_VALIDATOR` if those programs are not found.

| Path                                                    | Contents                                        |
| ------------------------------------------------------- | ----------------------------------------------- |
| `data/`                                                 | Compiled map records and hand-authored fixtures |
| `scripts/`                                              | Offline compilers that produce `data/`          |
| `src/neighborhoods/`                                    | Local names, coordinates, styles and exceptions |
| `src/generation/`                                       | Placement and city planning                     |
| `src/buildings/`, `streets/`, `terrain/`, `vegetation/` | Reusable geometry                               |
| `src/render/`, `src/shaders/`                           | Tile streaming, lighting and GLSL               |
| `src/viewer/`, `src/audio/`                             | Walking, map, search, clock and sound           |

**Coordinates.** Map records use local meters aligned to Boylston Street. [geography.ts](src/generation/geography.ts) converts them to Three.js as `(x, elevation + grade(x, z), -z)`.

**Add a neighborhood.** Follow the [neighborhood contract](src/generation/neighborhood.ts) and use [Back Bay](src/neighborhoods/back-bay/profile.ts) as the example. Register it in the [city input](src/neighborhoods/index.ts), [city profile](src/neighborhoods/profile.ts) and [build input](scripts/city.ts).

**Rebuild map data.** Follow the steps for the affected layer in [data/SOURCES.md](data/SOURCES.md). The compilers depend on each other's output, so keep the order given there.

## Limits

Façades, storefronts, vehicles and street furniture are partly inferred, so do not treat them as a survey. Only some Mission Hill houses open, without furniture and with inferred floor plans. Search coverage is partial and mobile is unsupported.

## Credits

Waterfront, Cambridge and other map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [data/SOURCES.md](data/SOURCES.md) lists all data and asset sources and licenses.

[Mote](https://github.com/3merillon/mote) is the basis for the procedural ground detail. Other references: [Boston Complete Streets](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=73), [LightweightVK Grass Field](https://github.com/corporateshark/lightweightvk_ai/blob/master/samples/001_GrassField.cpp), [GLSL Studies](https://github.com/gokayfem/glsl-studies), [Bob](https://github.com/Bndrwe/bob), [Solar-System](https://github.com/3merillon/Solar-System), [Curl-Noise](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) and [GPU Gems vegetation animation](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
