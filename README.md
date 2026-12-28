# Face map

Android app that shows a 3D face from data the owner pastes in. The app comes empty: no pictures, measurements or history are in this code. It goes online only to read two public version numbers (`data-version.txt` and the latest release name) so it can offer an update. Nothing is sent, and its data is left out of Android backups. Photos added in the app stay in its private storage. So do 3D scans: the camera pictures are worked on inside the phone and never sent.

`app/src/main/assets/www/index.html` is made by a script from the owner's private page, so don't edit it here.

`app/src/main/assets/www/facemesh` is MediaPipe Face Mesh 0.4.1633559619 by Google (Apache License 2.0, npm package `@mediapipe/face_mesh`), unchanged.
