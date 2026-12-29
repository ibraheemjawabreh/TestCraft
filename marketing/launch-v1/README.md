# TestCraft launch artwork

Open poster.html in a browser. Select a layout with ?concept=showcase&size=landscape or choose minimal, showcase, bold and portrait, landscape. Edit poster.html for copy and poster.css for positioning, device frames and colors. The bundled artwork and fonts support offline preview.

Run node marketing/launch-v1/render.cjs from the TestCraft repository to regenerate all six PNGs with the installed Playwright and Edge on Windows. No application build is needed to render the saved assets.

Optional refresh only: node marketing/launch-v1/capture.cjs uses the existing production build on localhost port 3279 and a fresh signed-out context. It replaces local screenshots and font copies. Review the public homepage and counts before re-exporting. The public summary displayed 3 paths, 14 modules, 98 lessons, 14 assessments and 70 assessment tasks. “Assessment Questions” follows the supplied campaign copy.

Logo source: public/TestCraft_logo.png. Typography: Space Grotesk Bold and Plus Jakarta Sans SemiBold from the site build. Original public homepage screenshots at 2x pixel density. The QA workspace is the homepage illustration.
