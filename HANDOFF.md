# PangyaXlab V5 Pages handoff

The prepared release is on `publish/v5`. The application build is
`971b9caaf43059e830d8f5b4d247e70182552577`. The existing Pages site is
still served from `main:/docs`.

1. With a GitHub account that has repository administration access, open
   [Settings → Pages](https://github.com/Zilswe/pangyaxlab-calculator/settings/pages).
   Keep **Deploy from a branch** and set the branch to `publish/v5` with
   folder `/docs`.
2. Monitor the [GitHub Actions runs](https://github.com/Zilswe/pangyaxlab-calculator/actions)
   until the Pages deployment for the publishing branch succeeds.
3. In a fresh browser session without a GitHub login, check [the existing site](https://zilswe.github.io/pangyaxlab-calculator/)
   and [V5](https://zilswe.github.io/pangyaxlab-calculator/v5/). Check that V5
   shows Build `971b9caaf430`, loads its formula files, and calculates
   Caliper `257.50y` for 1W Dunk Normal 300y, flag 224.42y, elevation
   −3.41m, wind 4m and bearing 80.9°. Repeat on iPhone Safari. Follow the
   V4 library link and check the Shot History and Special Shot Library UI.
4. If the deployment or live site checks fail, set Pages back to
   `main:/docs` and confirm the original website returns HTTP 200.
5. Record the Pages workflow run, the public checks, and the real iPhone
   result in `MASTER_PROJECT_STATUS.md`.

Browser storage belongs to the site origin. Users can transfer their own
history through the existing Export/Import tools without committing the
exported files or uploading them to GitHub Pages.
