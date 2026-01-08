---
tags: [learning, ui, debugging, performance]
created: 2026-01-03
description: Debugging UI jitter caused by input fighting, API spam, and scrollbar shifts
---

# UI Jitter Debugging: The "Perfect Storm"
**Date:** 2026-01-03
**Topic:** UI Performance & Layout Stability

We encountered a persistent "jitter" issue when synchronizing a header slider with a settings modal slider. It turned out to be a combination of three distinct issues interacting with each other.

## 1. The "Backseat Driver" (Input Logic Fighting)
**The Issue:**
Both the Header Slider and the Settings Slider were listening for `input` events and updating the same underlying data model. When the model updated, it would proactively push the new value back to *both* sliders.
If a user dragged the slider rapidly, the following loop occurred:
1. User moves slider to Value X.
2. Event fires -> Code updates Model to X.
3. Code immediately tells Slider to "Set value to X".
4. User's hand is still moving to Value Y.
5. The slider knob physically fights the user's mouse command vs. the code's command, causing vibration.

**The Fix:**
We modified the update function to accept a `sourceElement`. If the update came from the Header Slider, we update the data model but *skip* pushing the value back to the Header Slider itself (letting the user's hand remain the source of truth).

```javascript
// Don't update the element that triggered the change!
if (headerSlider && headerSlider !== sourceElement) headerSlider.value = cols;
```

## 2. The "Save Button Spam" (Network Flooding)
**The Issue:**
The slider's `input` event fires for every single pixel of movement. The original code triggered `API.saveStoryboard(config)` on every event.
This flooded the browser's main thread and the network stack with hundreds of API requests per second ("Save 5 cols!", "Save 6 cols!", "Save 7 cols!"). The heavy processing caused the entire page to stutter (lag).

**The Fix:**
Implemented a **Debounce** mechanism. The visual grid updates instantly (CSS), but the heavy API save call is delayed until the user stops moving the slider for 500ms.

```javascript
// Debounced save
if (saveTimeout) clearTimeout(saveTimeout);
saveTimeout = setTimeout(async () => {
  await API.saveStoryboard(storyboardData);
}, 500);
```

## 3. The "Scrollbar Dance" (Layout Shift)
**The Issue:**
This was the subtle cause of the "9 to 10" jitter.
- At **9 columns**, the cards are large, making the page tall enough to require a vertical scrollbar.
- At **10 columns**, the cards shrink, the page fits on one screen, and the scrollbar disappears.
- When the scrollbar vanishes, the viewport width increases by ~17px.
- Since the Header Slider is centered (`margin: 0 auto` or similar alignment), the removal of the scrollbar caused the *entire header* to jump ~8px to the right to re-center itself.
- Moving the slider back and forth around this threshold caused the UI to dance left and right.

**The Fix:**
Forced the vertical scrollbar track to always be visible, ensuring consistent viewport width regardless of content height.

```css
html {
  overflow-y: scroll; /* Forces scrollbar track to stay visible */
}
```

## Conclusion
"Jitter" is often not one bug, but a stack of issues:
1.  **Logic Circle:** Circular updates (inputs fighting).
2.  **Performance:** Main thread blocking (API spam).
3.  **Layout:** variable viewport width (Scrollbar shift).
