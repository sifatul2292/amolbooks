# Product video excerpts

Source: the owner's [shared Drive folder](https://drive.google.com/drive/folders/1vdtARFnoVDMOcBqGhzLPP4JLcNPnDthT).
Selected finished reel: [AmolBooks_StoryOfMuhammad_Reel_v2_subtitled.mp4](https://drive.google.com/file/d/1xaYNTitT0R7G1OeL8RCRPARz__1wsOBq/view), under Final Reel/v2.

| Asset | Source interval | Content |
| --- | --- | --- |
| book-preview.mp4 | 00:00–00:14 | Book cover and page flipping |
| inside-the-book.mp4 | 00:18–00:32 | Open book and chapter pages |
| reading-preview.mp4 | 00:48–01:02 | Reading preview and cover |

All excerpts are 360×640, 24 fps, H.264/AAC MP4 with fast-start metadata. Each JPG is a poster captured two seconds into its excerpt. The original 103 MB file is not committed. Existing source subtitles/branding and audio are retained; automatic playback is muted. Total MP4 size is about 3.3 MiB.

`api/src/main.ts` already serves these under `/api/storefront-assets/story-of-muhammad/` using Express static streaming with byte-range support. Deploy the six assets, `gtm-snippets/product-featured-videos.html` and its one-line snippet registration together. This route uses immutable caching; use new asset filenames if the footage changes. Production API_BASE is `https://apisub.amolbooks.com/api`; local previews use their own origin. The snippet adds only a section after the existing `app-product-details-area` on `/product-details/the-story-of-muhammad`; all native content remains in place.

One visible clip plays at a time. Clips pause offscreen, in background tabs and on route exit. Reduced-motion and data-saver preferences require manual play. Customers can pause and enable sound; the full source reel opens through the accompanying link. No Drive iframe or 103 MB source download is used by the product page.
