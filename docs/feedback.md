How to Run

cd Storyboard_Tool
npm start
Then open http://localhost:3000 in your browser.
Features
Grid View:
50-slot grid (configurable via controls)
Drag and drop cards to reorder
Double-click empty slot to add a shot at that position
Click "+ Add Shot" button to add at next available position
Click a card to open its detail page
Click status badge to cycle: draft → in-progress → approved
Delete button appears on hover 
> Not at the moment 

Detail Page:
View all images and videos in the shot folder
Edit prompts and notes (auto-saves on blur, or Ctrl+S)
> What does it mean "auto-saves on blur"? 

Double-click an image to set it as the card thumbnail
> At the moment, it opens a big preview of the image, and that's it. 

Click images to view full-size in lightbox
> What is Lightbox? The thing that allows the preview? 

Grid Controls:
Column count: 5, 8, 10, or 12
Responsive toggle (cards wrap based on window width)
Add/remove slots buttons
Folder Structure (per shot): When you create a shot named "Mirror Reflection", it creates:

shots/mirror-reflection/
├── images/   ← Drop your generated images here
├── videos/   ← Drop your video clips here
├── prompts.md ← Pre-filled template for image/video prompts
└── notes.md   ← Pre-filled template for process notes
The dark gothic theme matches your project aesthetic. Go ahead and try it out!