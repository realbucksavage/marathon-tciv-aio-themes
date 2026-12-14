# Marathon — Tau Ceti IV AIO Themes

> **Attribution and disclaimer**
>
> Bungie created *Marathon* and the original Cryo Archive menu artwork. The ship graphic is based on a screenshot of that menu.
>
> This is an unofficial, non-commercial fan project. It is neither affiliated with nor endorsed by Bungie or ANT ESPORTS. See [Bungie’s fan content guidelines](https://help.bungie.net/hc/en-us/articles/360049201911-Intellectual-Property-and-Trademarks).

Three animated themes for the 320 × 320 ANT ESPORTS 28R cooler display. Each shows live CPU and GPU temperatures, CPU and GPU usage, RAM usage, the date and the time.

| Horizon | Overhead | Split Panel |
| :---: | :---: | :---: |
| ![Horizon with a blue telemetry bar and curved horizon lines](docs/previews/horizon.gif) | ![Overhead with a wide ship view above three columns of readings](docs/previews/overhead.gif) | ![Split Panel with CPU and GPU readings flanking the ship](docs/previews/split-panel.gif) |

The previews use sample readings. On the cooler, ANT updates the numbers over a five-second animation running at 24 fps.

[Installation](#installation) · [Typography](#typography) · [Build from source](#build-from-source) · [Testing](#testing)

## Variants

- **Horizon** puts a blue strip above the readings and marks the bottom of the dial with *Tau Ceti IV*.
- **Overhead** gives the ship the most room. Three columns sit below the map against a black background.
- **Split Panel** rotates the ship between the CPU and GPU readings, with RAM below.

## Installation

You’ll need the ANT ESPORTS 28R Windows app installed in its default location. The installer adds all three themes at once.

1. If you have the packaged `marathon-tciv-aio-themes.zip`, extract the entire archive. If you downloaded the repository as source, [build the package first](#build-from-source).
2. Exit ANT ESPORTS 28R from the system tray.
3. Run `Install.cmd` in the extracted folder and approve the Windows administrator prompt.
4. Restart ANT ESPORTS 28R and select one of the slots printed by the installer.

The installer moves recognized earlier project files listed in the release history into a timestamped `CryoBackup-*` folder under the ANT application directory. If it finds an unfamiliar theme or video in a selected slot, it stops before changing any files.

### Choosing slots

Edit [slots.json](slots.json) before building to assign Horizon, Overhead and Split Panel to three different positive slot numbers supported by your ANT app. The slots can be in any order and do not need to be consecutive. Avoid slots used by other themes.

Slot numbers are embedded in the theme files. Rebuild after changing the mapping. Editing the release manifest or renaming files alone will not relocate a theme.

## Typography

The package includes everything the cooler needs. You don’t need to install fonts in Windows.

| Role | Default font | Alternative for custom builds |
| --- | --- | --- |
| Runner name | [Unbounded SemiBold](https://fonts.google.com/specimen/Unbounded) | [Archivo](https://fonts.google.com/specimen/Archivo) |
| Cryo Archive title | [Bodoni Moda](https://fonts.google.com/specimen/Bodoni+Moda) | [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond) |
| Labels and live readings | [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) | [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) |

### Why the original fonts aren’t bundled

The early design used Shapiro Wide Semi Bold, IvyPresto Display and KH Interference Site. This project has no redistribution rights for those files. The build uses open-source fonts from [Fontsource](https://fontsource.org/) and ignores private files in `fonts/`.

The runner name, title and labels are rendered into the video. Live readings need a font at runtime, so the installer copies Chakra Petch into the ANT app’s font folder. The alternatives above require changes to [the font mapping](src/fonts.cjs). Changing the live font also requires updating the packager, verifier and installer checksum.

## Art direction

The starting point was the screen that appears when you select Cryo in *Marathon*. The [red ship](assets/cryoShip.png) comes from that screenshot. The [renderer](src/frame.cjs) draws the angled grid, graduated rails and moving dial ticks around it. The green reticle pulses twice per loop.

| Element | Colour |
| --- | --- |
| Dial background | `#040407` |
| Active ticks and reticle | `#D2FF00` |
| Inactive ticks | `#334CFF` |
| Runner name | `#F6F6EE` |

## Build from source

Use Windows PowerShell 5.1, Node.js 22 or later with npm, FFmpeg on your PATH and the installed ANT ESPORTS 28R app. The packager loads the vendor assembly and factory templates from Program Files (x86). Only use trusted local theme files.

Run these commands from the project root.

```powershell
npm ci
$env:RUNNER_NAME = 'RUNNER'
.\Build.ps1 -Preview
```

Check the three `build/Preview<slot>.png` files before rendering the full loops. Preview mode leaves the existing installer package untouched.

**Your runner name is visible in every video and preview.** Replace `RUNNER` with your own name using characters supported by the Latin font subsets. If you omit the variable, the renderer reads the single Steam profile in the default Windows Steam folder. Set it explicitly if you have multiple profiles, don’t use Steam or plan to share your build.

```powershell
.\Build.ps1
```

The full build writes the themes, videos, previews, widget font, license and installer to `ArchiveSeries/`. Follow the [installation steps](#installation) using `ArchiveSeries/Install.cmd`.

### Release bundles

On your Windows build machine, enable the [pre-push hook](.githooks/pre-push) once per clone. Make sure FFprobe is on PATH alongside FFmpeg.

```powershell
git config --local core.hooksPath .githooks
```

Pushing a tag matching `v*` runs the tests and builds the tagged commit in a temporary directory with the display name `RUNNER`. If the build or verification fails, Git stops the push. Branch pushes and tag deletions skip the build.

The ZIP stays local at `build/marathon-tciv-aio-themes.zip`. Attach it to the matching GitHub release. Your personalized `ArchiveSeries/` stays untouched.

## Testing

With Node.js and npm installed, run the following from a fresh checkout.

```sh
npm ci
npm test
```

The tests cover profile selection, frame batching, animation rendering, widget layouts, encoding arguments and font compatibility. They run without Steam, FFmpeg, the ANT app or proprietary fonts. To check the actual ANT theme packages on Windows, run the preview build.

## License

- **Code** — No open-source license has been selected for the project code.
- **Artwork** — Bungie retains its rights to the original imagery shown in the ship graphic and previews.
- **Fonts** — The default families use the SIL Open Font License 1.1. Keep `ChakraPetch-OFL.txt` alongside `ChakraPetch.ttf` when sharing the package.
