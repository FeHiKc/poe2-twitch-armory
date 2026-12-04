# PoE 2 Armory

Stop opening extra tabs to search for a streamer's build on `poe.ninja`. **PoE 2 Armory** brings their Path of Exile 2 character directly into the Twitch video player so you can check everything while watching the stream.

## What It Does

- **Instant Build Overlay on Twitch:** Opens a clean, collapsible character panel right inside the Twitch player without interrupting the stream.
- **Replaces Manual poe.ninja Lookups:** Automatically finds the streamer's Path of Exile 2 character on `poe.ninja` and keeps it synced as they level up or swap to a new character.
- **Full Character Overview:** Inspect equipped gear, passive jewels, charms, and active/support skill setups with full in-game style tooltips.
- **Quick PoB & Profile Access:** Copy the character's Path of Building import code in one click, or jump straight to their `poe.ninja` page.

> **Note on smaller streamers:** Auto-detection relies on the Streamers section of `poe.ninja`. If a smaller streamer isn't listed there yet, you can still load their build manually by pasting any direct `poe.ninja/poe2` character link.

## Screenshots

| Overlay & Item Tooltip | Stream Overlay |
| --- | --- |
| ![Overlay & Item Tooltip](docs/1_v2.png) | ![Stream Overlay](docs/2_v2.png) |
| **Item Tooltip** | **Character Panel** |
| ![Item Tooltip](docs/3_v2.png) | ![Character Panel](docs/screen-chars-v2.png) |

## Installation

### From Chrome Web Store
- [Chrome Web Store ](https://chromewebstore.google.com/detail/dlcplfjbilfgmamogmhimfgomljcficd?utm_source=item-share-cb)

### Manual / Local (Developer Mode)
1. Download or clone this repository.
2. Open `chrome://extensions` in Google Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extension root folder (containing `manifest.json`).

## Security & Privacy

- Runs exclusively on `twitch.tv` and reads only public build snapshots from `poe.ninja`.
- No login, passwords, or account access required - never touches your Twitch, Steam, or Path of Exile accounts.
- No ads, trackers, or third-party data collection.

## Disclaimer

Unofficial fan-made extension. Not affiliated with Grinding Gear Games, Twitch, or `poe.ninja`.

## License

This project is licensed under the [MIT License](LICENSE).
