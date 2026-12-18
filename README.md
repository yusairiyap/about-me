# about-me

Yusairi Yap's portfolio, served by GitHub Pages at **https://yusairiyap.github.io/about-me/**.

One static page, no build step: plain HTML, CSS and a small script. The hero draws a slowly turning point cloud of hills on a canvas, with one blue cluster marking the Klang Valley. It pauses off screen, has a Pause button, and stays still for anyone who prefers reduced motion.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `404.html` | Page shown for a missing address |
| `styles/tokens.css` | Colours, type and spacing tokens (Hallmark Vantage theme) |
| `styles/base.css` | Base rules shared by every page |
| `styles/site.css` | The page's own styles |
| `scripts/site.js` | Point cloud, project switches, copy email, nav state |
| `assets/` | Favicon, app icons and the social preview image |
| `tools/` | Link checker and screenshot script used by CI |

## Run it locally

Any static server works, for example:

```bash
npx serve .
```

## CI/CD

- **Check site** (`.github/workflows/check.yml`) runs on every pull request and push to `main`: HTML validation, a local link and asset check, a script parse check, and screenshots at phone, tablet and desktop widths, uploaded as the run's `screenshots-<run>` artifact.
- **Deploy to GitHub Pages** (`.github/workflows/deploy.yml`) publishes the site on every push to `main`.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Design

Built with the [Hallmark](https://github.com/nutlope/hallmark) design skill, Vantage theme. The decisions are recorded in the comment at the top of `styles/site.css`.
