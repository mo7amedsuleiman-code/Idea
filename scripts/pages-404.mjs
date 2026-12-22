// GitHub Pages serves 404.html for any path it has no file for. Shipping the
// built index.html as 404.html lets a client-side route (e.g. /Idea/vision)
// render on a cold load or hard refresh, with the URL intact.
import { copyFileSync } from 'node:fs'
copyFileSync('dist/index.html', 'dist/404.html')
