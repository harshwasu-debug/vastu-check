# Vastu tool: plan (19 Dec 2026)

## Status (19 Dec 2026)
- Built for the owner's parents: an Android phone, English only, with both
  "walk and point" and "plan photo" modes.
- Files: `index.html` (screens), `vastu.js` (maths and rules), `wmm2025.js` (magnetic model), `test.js`.
- Checks: `node test.js` passes. True-north maths matches 113 official WMM test points.
- Online at https://harshwasu-debug.github.io/vastu-check/ (public GitHub repo
  harshwasu-debug/vastu-check). To update it, commit and push in this folder.
- Not tested yet: the compass on a real phone, and a real plan with a known Vastu result.
- Left out: PDF plans (photos only) and zooming the plan to tap corners.

## What you chose
- Layout: a floor plan picture, or a typed room list when there is no plan.
- Method: the 16 zones and the classic 45-deity grid, side by side.
- User: clients or family use it themselves, and it ends in a report.
- Direction: a phone compass reading, corrected to true north.

## How it works (one web page that runs in the browser)
1. **Upload the plan.** This can be an image or a PDF.
2. **Trace the outline.** The user clicks the corners of the home's outer wall.
3. **Mark the rooms.** The user clicks each room's corners and picks a name, such as Kitchen.
4. **Enter the compass reading and the city.** The tool works out the gap between
   compass north and true north for that city and year, using the World Magnetic Model.
5. **Find the true centre.** The tool uses the centre of the shape's area, so odd
   shapes and cut corners are handled. It also shows the missing and extended corners.
6. **Draw the grids on the plan:**
   - 16 zones of 22.5 degrees each, measured from the true centre.
   - The 9 x 9 grid of 45 deities, turned to true north.
   - 32 entrance positions around the outer wall, so the main door gets its place.
7. **Check the rules.** Each room is matched to the zone where most of its area falls.
   It is then checked against a rule list, such as kitchen in the south-east = good.
8. **Report.** The page shows a picture with the grids drawn on, a table of each room
   with its zone and a good, neutral or bad result, the main door's position, and fixes.
   The report can be printed or saved as a PDF.

## Accuracy: what the tool can and cannot promise
- **Exact:** the centre, the angles, the zones, the grid and the door position.
  These are measured, not guessed.
- **Depends on the user:** a phone compass can be 5 to 10 degrees off near steel
  or electrical items. The page will tell users to take three readings away from
  metal, and it will average them.
- **Not exact:** the rules. Different Vastu schools disagree on some rooms. The rule
  list will be one file you can read and change, with the source of each rule.
- **Rule source (decided 19 Dec 2026):** the owner has no preference. Use the rules
  that the classic texts (Mayamatam, Manasara, Vishwakarma Prakash) and the main
  modern schools agree on. Where they disagree, mark the rule "experts differ" and
  show both views. Do not give one of those views as the final answer.

## Privacy
- Plans stay in the user's browser and are not sent anywhere.

## Where it lives
- Code: `E:\Cloud Kitchen\Claude Projects\Stars\Vastu\`
- Online: one private page link that you share with clients when you are ready.

## Build order
1. The page with plan upload, outline tracing, compass input and the 16-zone overlay.
2. Room marking and the rule check.
3. The 45-deity grid and the 32 entrance positions.
4. The printable report, and the typed room list for homes with no plan.
5. Test on 2 real plans whose Vastu result you already know.
