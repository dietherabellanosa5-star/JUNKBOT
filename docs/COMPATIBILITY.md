# Compatibility and Safety Policy

Every listing must declare exactly what it supports. A file being downloadable does not mean it can be installed into every game.

## Compatibility labels
- **Minecraft Bedrock:** content intended for compatible Bedrock editions. Listings must identify supported game versions, device/renderer limitations, and installation steps. Bedrock packs are not assumed to work on Java Edition.
- **JunkBot Viewer:** content validated for JunkBot's own supported viewer and scene formats.
- **Roblox Studio asset:** asset intended for creator use in Roblox Studio, subject to Roblox's own requirements.
- **External resource:** a link or file intended for a separately named tool or platform.
- **Reference / documentation:** informational content that is not directly installable.

## Roblox limitations
Minecraft Bedrock categories include add-ons, behavior packs, resource packs, texture packs, shaders/visuals, worlds/maps, skins, audio, UI/HUD, animations/particles, and creator tools. `.mcpack`, `.mcaddon`, and `.mcworld` files are treated as archive packages and must pass quarantine scanning and archive preflight. Device and renderer support varies, especially for shaders.

The official Roblox client does not provide a universal third-party resource-pack or shader installation mechanism. JunkBot must not promise that arbitrary uploads can alter the official Roblox mobile or desktop client. Roblox Studio categories cover plugins, models/assets, scripts/templates, UI, and audio. Creators must state the Studio version or supported workflow where relevant, include source/usage instructions, and only distribute content they created or are licensed to share. Scripts are source resources for use in Studio projects; JunkBot does not inject code into Roblox clients, bypass platform protections, or distribute exploit executors. Any Roblox-related content must use authorized workflows and accurately explain whether it is for Roblox Studio, a standalone viewer, or an external resource.

## Upload safety
- Accept only documented file formats and enforce size limits.
- Store new uploads in private quarantine until checks pass.
- Validate archive paths and reject traversal, nested archive abuse, and suspicious file types.
- Scan files where scanning is available.
- Never execute uploaded scripts or binaries on the server or client.
- Use signed, expiring download URLs where appropriate.
- Keep file hashes, uploader identity, review status, and audit events.
- Provide reporting, takedown, and appeal workflows.

## Creator rights
Creators must confirm they own or have permission to distribute submitted content. Provide a clear copyright complaint and takedown process. Do not imply JunkBot is affiliated with Roblox Corporation or any other game publisher without authorization.
