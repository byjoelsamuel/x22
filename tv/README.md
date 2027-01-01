# x22 on a Samsung TV

For Samsung TVs from 2024 or newer (Tizen 8). Samsung only lets you load your own apps if they are signed with a certificate made for your TV. It's free, and you do it once.

## 1. Set up your PC

1. Install [Tizen Studio](https://developer.tizen.org/development/tizen-studio/download).
2. Open its **Package Manager → Extension SDK** and install **TV Extensions** and **Samsung Certificate Extension**.
3. Add these two folders to your PATH (they are inside the folder you installed to, usually `C:\tizen-studio`): `tools` and `tools\ide\bin`.

## 2. Turn on Developer Mode on the TV

1. Open **Apps** and press **1 2 3 4 5** on the remote (or on its on-screen number pad).
2. Turn **Developer mode** on and enter your PC's IP address.
3. Hold the power button until the TV restarts.

## 3. Make the certificate

1. Connect to the TV, using its IP address:

   ```bash
   sdb connect TV-IP
   ```

2. In Tizen Studio open **Tools → Certificate Manager**, press **+** and choose **Samsung → TV**.
3. Name the profile `x22`, create an author certificate and sign in with your Samsung account.
4. Create the distributor certificate. Your TV's ID (DUID) is filled in when it's connected.

Keep the certificate files and their password somewhere safe, and never put them in this repo. Updates need the same author certificate.

## 4. Load x22

Download [x22-tv.wgt](https://github.com/byjoelsamuel/x22/releases/latest/download/x22-tv.wgt). In that folder, right-click and choose **Open in Terminal** (PowerShell), then run these one by one. The name for the last one is in the right-hand column of `sdb devices`.

```bash
mkdir x22-tv
```

```bash
tar -xf x22-tv.wgt -C x22-tv
```

```bash
tizen package -t wgt -s x22 -o "$PWD" -- "$PWD\x22-tv"
```

If that warns `Not found tizen signature file`, the certificate profile isn't called `x22`.

```bash
sdb devices
```

```bash
tizen install -n x22.wgt -t TV-NAME
```

To update, delete the `x22-tv` folder and the two `.wgt` files, then do step 4 again. Keep the same certificate.

## 5. Sign in

Scan the code on the TV with your phone and approve it. This needs the current homelab side (`git pull && docker compose up -d --build` in `deploy`). You can also type your Navidrome login with the remote.

## The remote

| Button | What it does |
| --- | --- |
| Arrows, OK | Move and select |
| Back | One screen back |
| Play/pause | Play or pause, on any screen |
| Channel up/down | Next or previous song |

## Develop

Run `npm ci` in `web` and in `tv`, then in `tv`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Opens it in a browser. Arrow keys, Enter and Escape are the remote |
| `npm test` | Unit tests |
| `npm run build` | Makes `out/x22-tv.wgt` |
