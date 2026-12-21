# CodeEmbed

CodeEmbed is a read-only code viewer for articles and documentation. Highlight several ranges in one snippet, link to them from your article and let readers copy the lines they need.

[Try the playground](https://codeembed.euanh.com/) · [Open the two highlighted ranges](https://codeembed.euanh.com/#example-L25-L26,L30-L31)

CodeEmbed is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE).

![CodeEmbed playground showing TypeScript lines 25–26 and 30–31 highlighted in the Forest theme, with the settings panel alongside.](docs/images/playground.png)

## Highlight multiple ranges

Drag over the line numbers from 25 to 26, then hold Ctrl (⌘ on Mac) and drag from 30 to 31. Choose **Highlight** to save both ranges as `highlight="25-26,30-31"`. **Get embed** generates HTML you can paste into your page.

To draw attention to a few lines while keeping the rest of the function visible, turn on **Dim other lines**. This Python example uses `theme="github-light" highlight="2,5-6" focus`.

![Python in GitHub Light with line 2 and lines 5–6 highlighted. The surrounding function is dimmed.](docs/images/focus.png)

## Bring your VS Code theme

Open [Browse](https://codeembed.euanh.com/?themes=1) to compare 16 built-in themes or [try a custom JSON theme](https://codeembed.euanh.com/?import=sample) and click **Import JSON**.

![The theme library compares the same code across sixteen light and dark themes.](docs/images/library.png)

1. In VS Code, run [**Developer: Generate Color Theme from Current Settings**](https://code.visualstudio.com/api/extension-guides/color-theme) from the Command Palette. Copy the result into **Settings → Import** in CodeEmbed. You can also drop a JSON, JSONC or VSIX file onto the playground.
2. For a pack, click a variant to apply it. **Browse → Saved** lets you reuse, download or remove imports. The playground reads files locally and stores the colors and TextMate rules in your browser. It never runs extension code.
3. Use **Get embed → Include theme in HTML** for a standalone snippet with `theme-data`. For several pages, choose **Hosted JSON**, download the file, host it and enter its path, such as `/themes/aurora.json`. The resulting `theme-src` resolves relative to the article. A separate origin must allow CORS. Use HTTPS or localhost.

Both options share the theme with readers. Check its redistribution terms before publishing. JSON files can be up to 2 MiB and VSIX files up to 32 MiB. Includes must resolve inside the VSIX. For themes that depend on external files, export the active colors from VS Code. Language-server semantic tokens are outside the renderer.

## Run the playground

Use Node.js 20+ and npm. From a terminal run these commands in the repository.

```sh
npm run setup
npm run dev
```

Open [the local playground](http://127.0.0.1:4173/). Switch between **One line**, **Range** and **Multiple ranges** under **Highlight lines**. Edits disappear on reload. Shareable playground links are limited to the built-in sample.

### Git email privacy

Run `npm run hooks` once per clone, or use `npm run setup` above. Git does not activate repository hooks on clone. The installer uses a local `core.hooksPath` and stops if other hooks are configured.

Before committing, set `git config --local user.email "YOUR_NOREPLY_ADDRESS"` using the noreply address in your [GitHub email settings](https://github.com/settings/emails). Run `npm run privacy` to check your effective author, committer and staged text. The hooks also check commit messages and the history being pushed. Use `npm run privacy:history` to check the current branch.

These are local checks for Git identity and email-shaped text. They cannot catch every possible disclosure, such as text inside screenshots. CI checks the history again before building, after the push has already reached GitHub.

## Embed in a website

Use **Get embed** in the [hosted playground](https://codeembed.euanh.com/) for a versioned script URL. To self-host, download the [v1.0.0 browser ZIP](https://github.com/EuanHoll/CodeEmbed/releases/download/v1.0.0/code-embed-1.0.0.zip) and copy its entire `code-embed/` folder to your site's static root. Keep the `chunks/` directory alongside `code-embed.js`. Serve JS modules over HTTP(S). Load the module once per page.

To build from source instead, run `npm run build` and copy the contents of `dist/` into `/code-embed/` on your site.

```html
<script type="module" src="/code-embed/code-embed.js"></script>

<p>See the <a href="#parser-L26">payload limit</a>.</p>
<code-embed id="parser" language="ts" file="server/pages.ts"
            start="24" highlight="26" theme="forest" wrap><pre><code>function check(bytes: number) {
  const max = 8_000_000;
  if (bytes &gt; max) throw Error('Byte limit');
}</code></pre></code-embed>
```

Escape code as HTML text (especially `&` and `<`). The preformatted content remains readable without JavaScript. For dynamic content, set the element's `.code` property to a plain string after registration. Never pass untrusted code to `innerHTML`.

- **Lines** use the displayed numbers. `start` defaults to 1. `highlight="3,7-9"`, `added="4"` and `removed="5-6"` support lists and inclusive ranges.
- **Interaction** — drag in either direction over the numbers, or click a number and Shift-click another. Ctrl/⌘-click toggles individual lines and Ctrl/⌘-drag adds another range. Copy uses the selected lines in source order, or the full snippet when there is no selection. Escape cancels an active drag or restores the original highlights. Clipboard access requires HTTPS or localhost.
- **Links** — set a unique `id` to enable link copying. Link to `#parser-L26`, `#parser-L24-L26` or `#parser-L24-L25,L27` from prose. The `line-select` event bubbles with the selected lines in `detail` (for example `24-25,27`), or an empty string on clear. Read `.selectedLines` or call `.clearSelection()` to reset.
- **Read-only** — add the boolean `readonly` attribute when readers shouldn't change what is highlighted. Your `highlight`, `added` and `removed` lines render as usual, but clicking, dragging, the keyboard and `#parser-L26` links don't select lines. The page URL is never changed, `line-select` doesn't fire from reader input and `.selectedLines` stays empty. Line numbers become plain text with no button role or pointer cursor, and the link button is hidden. Copy still copies the whole snippet. Toggle the attribute or the `.readOnly` property at runtime. Turning it on clears any selection and fires `line-select` with an empty string. Turning it off restores normal behaviour. [Try a read-only example](https://codeembed.euanh.com/?readonly). The v1.0.0 downloads don't include this attribute yet, so build from source to self-host it.
- **Appearance** — `focus` dims unmarked lines, `wrap` wraps long lines. Both are boolean HTML attributes. Omit them to disable. Set CSS variables on the host for `--code-embed-font`, `--code-embed-size`, `--code-embed-accent`, `--code-embed-radius`, `--code-embed-tab-size` and `--code-embed-max-height`.
- **Language** — TypeScript, JavaScript, TSX, JSX, Python, HTML, CSS, JSON, shell, Rust, Go, SQL, Zig, C++, Java and YAML. Unknown languages use plain text. The playground lists the accepted names.
- **Themes** — `forest` (default), `dark-plus`, `light-plus`, `github-dark`, `github-light`, `dracula`, `nord`, `catppuccin-mocha`, `catppuccin-latte`, `tokyo-night`, `one-dark-pro`, `rose-pine-dawn`, `solarized-light`, `monokai`, `material-theme-lighter` and `vitesse-light`. Grammars and additional themes load on demand.

## Optional local npm package

For a project with a bundler, download the [v1.0.0 package](https://github.com/EuanHoll/CodeEmbed/releases/download/v1.0.0/euanh-code-embed-1.0.0.tgz) or run `npm run build` then `npm pack` here. In the consuming project, run `npm install /path/to/euanh-code-embed-1.0.0.tgz` with the path to the archive. The package is available through GitHub Releases and remains unpublished on npm.

Use `import '@euanh/code-embed'` in the browser entry point. On the server, use `import { renderCode } from '@euanh/code-embed/render'`.

## Custom themes and server rendering

For a trusted VS Code theme, provide a resolved Shiki-compatible theme object with a name, colors and TextMate token rules. Resolve includes and JSON comments before import. Editor extensions and language-server semantic highlighting are outside this renderer.

```js
import { registerTheme } from '/code-embed/render.js'

const theme = await fetch('/theme.json').then(response => response.json())
await registerTheme({ ...theme, name: 'custom' })
await import('/code-embed/code-embed.js')
```

Set `theme="custom"` on the element. In Node, import the server entry point from the build. Register custom themes in each environment where a fresh render is needed.

```js
import { renderCode } from './dist/render.js'

const html = await renderCode(source, {
  id: 'parser', file: 'server/pages.ts', language: 'ts',
  start: 24, highlight: '26,31', wrap: true,
})
```

Pass `readonly: true` to render a read-only viewer. The returned element keeps the `readonly` attribute, and its line numbers are plain text instead of buttons.

The returned HTML contains styles and highlighted lines. Load the browser module for interactions. It upgrades pre-rendered viewers without fetching the syntax engine until a fresh render is needed. The current renderer emits inline CSS and token styles, so check your site's style policy.

## Markdown with Mistune 3

[The Python mixin](examples/mistune_code_embed.py) adds code fences to an existing renderer. Keep your existing link and image handling, and serve the module as shown above.

```python
from mistune_code_embed import CodeEmbedMixin

class ArticleRenderer(CodeEmbedMixin, SafeHTMLRenderer):
    pass
```

Use `ArticleRenderer()` when constructing the Mistune Markdown parser. Provide a language after the opening fence. The mixin escapes source and accepts only known options. Add `readonly`, `wrap` or `focus` without a value to turn them on.

````markdown
```ts id=sample file="hello.ts" start=9 highlight="10" theme="forest" wrap
const message = 'Hello'
console.log(message)
```
````

## Verification and hosting

```sh
npm test
uv run --no-project --with mistune==3.3.4 python examples/test_mistune.py
```

The first command type-checks, builds, runs Node tests and exercises the production site in Chromium. The second runs the optional Python integration tests.

The [hosted playground](https://codeembed.euanh.com/) generates embeds with a versioned script URL. The build creates the standalone playground in `site/` with local fonts and assets. The npm package is unpublished.

## Feedback

Use the [issue forms](https://github.com/EuanHoll/CodeEmbed/issues/new/choose) for bugs and feature requests. Please keep examples small and remove private code or credentials. Pull requests are disabled. See [SECURITY.md](SECURITY.md) for private vulnerability reports.

## Licence

You can use and modify CodeEmbed for noncommercial purposes, including personal projects and study. The [full licence](LICENSE) also permits use by certain organisations regardless of funding. If you want to use CodeEmbed in a paid product or for another commercial purpose outside those permissions, obtain separate permission first.

When sharing copies, include the licence text or [its URL](https://polyformproject.org/licenses/noncommercial/1.0.0) and retain any required notices. Third-party dependencies, fonts and themes keep their own licences. Your snippets remain yours.
