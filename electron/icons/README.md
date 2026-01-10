# App Icons

Place your app icons here before building:

- `icon.ico` - Windows icon (256x256 minimum, can include multiple sizes)
- `icon.icns` - macOS icon (1024x1024)
- `icon.png` - Linux icon (512x512 or 1024x1024)

## Quick Icon Generation

You can use online tools or ImageMagick to generate icons from a single PNG:

```bash
# If you have ImageMagick installed:
# From a 1024x1024 PNG source

# Windows ICO (multi-resolution)
convert icon-source.png -define icon:auto-resize=256,128,64,48,32,16 icon.ico

# macOS ICNS (requires iconutil on Mac)
mkdir icon.iconset
sips -z 16 16     icon-source.png --out icon.iconset/icon_16x16.png
sips -z 32 32     icon-source.png --out icon.iconset/icon_16x16@2x.png
sips -z 32 32     icon-source.png --out icon.iconset/icon_32x32.png
sips -z 64 64     icon-source.png --out icon.iconset/icon_32x32@2x.png
sips -z 128 128   icon-source.png --out icon.iconset/icon_128x128.png
sips -z 256 256   icon-source.png --out icon.iconset/icon_128x128@2x.png
sips -z 256 256   icon-source.png --out icon.iconset/icon_256x256.png
sips -z 512 512   icon-source.png --out icon.iconset/icon_256x256@2x.png
sips -z 512 512   icon-source.png --out icon.iconset/icon_512x512.png
sips -z 1024 1024 icon-source.png --out icon.iconset/icon_512x512@2x.png
iconutil -c icns icon.iconset
```

## Temporary: Use Default

If you don't have custom icons yet, Electron will use a default icon.
The build will work but display a generic app icon.
