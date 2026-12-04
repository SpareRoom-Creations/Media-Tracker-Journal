// Folds the Vite build into one self-contained page for the Claude artifact:
// dist/media-journal.html, with the CSS and JS inlined.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = "dist/public/assets";
const files = readdirSync(dir);
const css = readFileSync(join(dir, files.find((f) => f.endsWith(".css"))), "utf8");
const js = readFileSync(join(dir, files.find((f) => f.endsWith(".js"))), "utf8");

const page = `<title>Media Journal</title>
<meta name="description" content="Log the TV shows, movies and podcasts you watch, with ratings, thoughts and recommendations.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>
:root { color-scheme: light; }
html, body { background: hsl(42 30% 96%); color: hsl(214 28% 18%); }
${css.replace(/<\/style/gi, "<\\/style")}
</style>
<div id="root"></div>
<script type="module">
${js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--")}
</script>
`;
writeFileSync("dist/media-journal.html", page);
console.log(`dist/media-journal.html  ${(page.length / 1024).toFixed(0)} KB`);
