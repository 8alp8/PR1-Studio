# PR1 Studio

Learn object-oriented programming fundamentals and prepare for exams with 100 original, exam-style C++ exercises. Write, compile, test, and score your solutions directly in the browser.

## 🚀 Live Demo

No installation required. You can try it directly in your browser:

👉 [![Launch App](https://shields.io▶_CLICK_HERE_TO_TRY-2ea44f?style=for-the-badge)](https://8alp8.github.io/PR1-Studio/)

![PR1 Studio workspace showing a C++ editor and a Markdown exercise](docs/preview.png)

## Features

- 100 Markdown exercises with starter files and tests
- C++20 compilation in the browser
- 30-point basic functionality and 10- and 15-point bonuses
- Local autosave, reset, and submission

## Publish with GitHub Pages

1. Push the contents of this folder to the root of a GitHub repository. Keep `index.html`, `.nojekyll`, `docs/`, and `vendor/` in place.
2. Open **Settings → Pages → Build and deployment**.
3. Choose **Deploy from a branch**, then select `main` and `/(root)`.
4. Save and share the URL displayed on the Pages screen after deployment.

The compiler files are large. Use Git or GitHub Desktop to push them.

## Usage

No local installation is required for learners. The first compilation downloads approximately 115 MB of compiler resources. Use a current browser with WebAssembly exception handling support.

Workspaces, scores, and submissions are stored in the current browser. Clearing browser data removes them. They do not sync across devices.

## Project contents

The exercise descriptions and starter files are in `catalog-data.js`. The compiler and its license notices are in `vendor/`.

This project uses YoWASP Clang, browser_wasi_shim, and wasi-sdk libraries. Their license files are included under `vendor/`.
