# ZIP migration inventory

Public scope is based on the archived homepage, the public menus and footer, linked pages and related articles, and the archive URLs used by article pagination. The archive's public pages were rendered on this Mac with outbound HTTP disabled. HTML, local CSS, and school-authored browser scripts were carried over where required. Node.js now serves the pages, search, archives, pagination, redirects, and assets. The Strapi seed contains 108 public articles, 10 admissions FAQs, four bilingual homepage highlights, and 780 editable media groups. Article publication timestamps come from the ZIP export. Images and other files are fingerprinted and byte-identical files are shared across routes.

The public site serves the bilingual homepage and its university map, the school pages, About Us, Parents Club, Careers, Admissions, student achievements, the three educational pillar pages, and article/category/tag archives. The ZIP's registration short link, Calendly scheduling, WhatsApp, and external magazine reader and download URLs remain in the website. The external services were outside the ZIP-only verification scope.

| Archived address | Replacement |
| --- | --- |
| `/digital-classroom/` | `/digital-classroom-2/`, the archive's custom Digital Classroom page |
| `/programs/guidance/` | `/programs/career_planning/`, the retained guidance program page |
| `/registration-form/` | `/daftar/`, which contains the archived registration link |
| `/blog/` | `/articles/` |
| `/home/` | `/` |
| `/about/` | `/about-us/` |
| `/2022/09/14/eduversal-mathematics-competition/` | `/post/eduversal-mathematics-competition/` |
| `/2022/10/04/class-dojo-sd-pribadi/` | `/post/class-dojo-sd-pribadi/` |
| `/2022/09/14/osis-pribadi-depok/` | `/post/osis-pribadi-depok/` |

The duplicate Digital Classroom page's WordPress comment form was retired with that duplicate. The archive's sample, under-construction and unpublished pages, obsolete campus and school experiments, and graduation announcement pages and individual letters were outside the retained visitor navigation. The replacement excludes WordPress PHP, plugins, admin, databases, user records, and unreferenced uploads. Visitor-facing CSS and compiled browser assets that the archived layout needs are served as static assets, under `/assets/`.

## Media gaps

These archived originals were absent. The replacement uses the matching thumbnail from the ZIP for each one.

| Absent original in `wp-content/uploads/` | Retained page |
| --- | --- |
| `2022/09/Siswa-Olymp-min1.png` | Admissions |
| `2023/02/DSC_0558.jpg` | Pribadi Got Talent 2023 |
| `2023/02/IMG_20230124_155112-e1676443226348.jpg` | Pribadi Got Talent 2023 |
| `2023/02/IMG_44131-e1676443064945.jpg` | Pribadi Got Talent 2023 |
| `2023/02/IMG_45001.jpg` | Pribadi Got Talent 2023 |
| `2023/02/Pribadi-Mengajar-2.jpg` | Pribadi Mengajar 2023 |
| `2023/03/IMG_9003-scaled.jpg` | Binus Campus Tour |

`2023/02/PISA-1.png` from **Fun Reading Camp: Keeping a Sharp Mind in a Fun Way** had no matching file in the ZIP. That image is unavailable. The retired Digital Classroom duplicate also referenced an unavailable `2022/09/Digital-Classroom.jpg` and its 300×169, 768×432, 800×450 and 1024×576 variants. The retained custom page uses its own archived media.

## Local verification

The production builds passed for both applications. The Node.js smoke test checked all 141 routes, public article dates, article pagination and search, legacy redirects, a media byte-range response, and the archived admissions links. Local browser tests exercised desktop and mobile navigation, language switching, map country selection and zoom, the homepage carousel, the FAQ accordion, a gallery, and the Calendly handoff using a test double. External browser requests were intercepted. The local Strapi test confirmed that the website token cannot write, Authors cannot publish, Editor draft edits remain unpublished, and a published change becomes visible on the website. The original article title was restored and the temporary verification accounts were removed.
