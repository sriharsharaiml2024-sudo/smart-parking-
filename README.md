# ParkSense: AI smart parking

Live camera slot detection (TensorFlow.js COCO-SSD), booking at ₹50/hour and hourly availability forecasting.

## Run on your computer
1. Install [VS Code](https://code.visualstudio.com) and its "Live Server" extension.
2. Open the `smart-parking` folder in VS Code.
3. Right-click `index.html` and choose "Open with Live Server".
4. Allow camera access.

Without VS Code: run `python -m http.server 8000` in the folder, then open http://localhost:8000.

## Publish on GitHub Pages
1. Sign in at github.com and create a public repository named `smart-parking`.
2. Choose "uploading an existing file", drag in all four files (the files, not the folder) and commit.
3. Go to Settings > Pages. Under "Build and deployment", pick "Deploy from a branch", then `main` and `/ (root)`. Save.
4. After a minute or two, open `https://YOUR-USERNAME.github.io/smart-parking/`.

## Use it on a phone
1. Open the GitHub Pages link in Chrome or Safari and allow the camera.
2. Fix the phone on a stand with a clear view of the parking area.
3. Tap "Start camera", then "Mark a slot" and drag over each space. Repeat for every slot.
4. If the phone moves, remove all slots and mark them again.

## Demo video
- **Try demo video** plays a file named `demo.mp4`. Add a short clip of a parking lot (filmed from above or at an angle) to the same folder as `index.html` and upload it to GitHub with the other files. Keep it under about 25 MB.
- **Upload video** lets anyone pick a parking-lot video from their own device.
- Mark the slots again for each video, because slot boxes depend on the camera view. Demo footage is not added to the forecast history.

## Limits of this version
- Bookings and history are stored only in that browser. Other users cannot see them.
- There is no online payment or login.
- The forecast is an average by hour of day, and shows estimates until it has data.
- Detection needs a good view and light. Test it with real vehicles.
