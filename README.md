<p align="center"><img src="docs/assets/branding/logo.png" width="76" alt="TestCraft"></p>

# TestCraft

![TestCraft — Learn. Practice. Improve.](docs/assets/branding/banner.png)

![Next.js 15](https://img.shields.io/badge/Next.js-15-222222) ![React 19](https://img.shields.io/badge/React-19-156079) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6) ![Supabase](https://img.shields.io/badge/Supabase-126849)

**Learn. Practice. Improve.** · [Open TestCraft](https://testcraftt.netlify.app) · [العربية](README.ar.md) · [v1.0.0 in preparation](docs/releases/v1.0.0.md)

TestCraft is a bilingual learning platform for Software Testing and Quality Assurance. It pairs structured lessons with practical exercises, interactive assessments and progress tracking.

## About TestCraft

A tester needs to decide what to check, how to describe a failure and which evidence helps a developer reproduce it. TestCraft helps beginners, developers and early-career testers practice these decisions in Arabic or English. Each path connects concepts to examples and gives learners a way to check their understanding before moving on.

## How learning works

- **Study and practice.** Follow modules in order, try interactive lesson activities and return to completed lessons.
- **Check your skills.** Module assessments support choices, matching, ordering, scenarios, bug reports and test cases. Structured answers can be scored automatically. Reviewers evaluate written work.
- **Track progress.** Resume from the student dashboard, see module completion and earn achievement badges.
- **Choose your experience.** Use Arabic (RTL) or English (LTR), light or dark themes and responsive layouts on phones, tablets and desktops.
- **Sign in.** Email and Google authentication use Supabase Auth. Server-side session checks and database access policies protect learner records.

## Learning paths

The public catalog at release preparation lists **3 paths · 14 modules · 98 lessons · 14 module assessments · 70 questions**. The catalog can change independently of the application version.

| Path | Focus | Modules | Lessons | Assessments |
| --- | --- | ---: | ---: | ---: |
| QA Foundations | Testing concepts, test design and communicating defects | 5 | 35 | 5 |
| Web Application Testing | Browser behavior, forms and end-to-end user journeys | 5 | 35 | 5 |
| API Testing | HTTP requests, response validation and error handling | 4 | 28 | 4 |

## Product tour

Playwright captures of the public site and isolated student components. The learner profile, progress and assessment example are synthetic.

<img src="docs/assets/screenshots/homepage.png" alt="Homepage" width="860">

<details>
<summary>Explore the paths, lesson, assessment and student experience</summary>

**Learning paths**

<img src="docs/assets/screenshots/paths.png" alt="Learning paths" width="860">

**Lesson**

<img src="docs/assets/screenshots/lesson.png" alt="Lesson" width="860">

**Sample assessment**

<img src="docs/assets/screenshots/assessment.png" alt="Sample assessment" width="860">

**Student dashboard**

<img src="docs/assets/screenshots/dashboard.png" alt="Student dashboard" width="860">

**Progress**

<img src="docs/assets/screenshots/progress.png" alt="Progress" width="860">

**Badges**

<img src="docs/assets/screenshots/badges.png" alt="Badges" width="860">

**Arabic on mobile**

<img src="docs/assets/screenshots/mobile.png" alt="Arabic on mobile" width="215">

</details>

## Technology

| Area | Implementation |
| --- | --- |
| Web and server | Next.js 15 App Router, React 19, TypeScript, Server Components, Server Actions and route handlers |
| Interface | Tailwind CSS, Radix UI, next-themes, locale routes and Arabic/English dictionaries |
| Data and identity | Supabase Auth, PostgreSQL, row-level security, database functions and Zod validation |
| Verification and hosting | Node.js tests, PGlite, Playwright, Netlify |

## Local development

Use Node.js 24 and npm 11. Select the reviewed branch or tag you intend to run before installing. The release tag is pending approval.

```sh
git clone https://github.com/ibraheemjawabreh/TestCeaft.git
cd TestCeaft
npm ci
```

**Database prerequisite.** Use an isolated development Supabase project with a reconciled schema and synthetic data. Historical migrations 002 and 003 are missing. A clean database bootstrap from this checkout is unverified. Never blindly replay historical migrations against an existing project.

Copy `.env.example` to `.env.local` and replace placeholders with development values. Keep the service key exclusively on the server. Optional generation settings can stay unset for ordinary learning flows.

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_DEV_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_DEV_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_DEV_KEY
ALLOW_DEMO_SEED=false
```

Run `npm run dev` and open [English](http://localhost:3000/en) or [Arabic](http://localhost:3000/ar). Development uses `.next-dev`. Production builds use `.next`.

### Verification and production preview

Run in order. The browser suite requires a completed build, free ports 3008 and 3207, and Edge on Windows or `npx playwright install chromium` elsewhere. Use a clean test environment. Stop the development server before starting the production preview on port 3000.

```sh
npm test
npm run lint
npm run type-check
npm run build
npm run test:ui
npm start
```

## Repository guide

| Location | Purpose |
| --- | --- |
| `src/app`, `src/components` | Localized routes, server endpoints and interface components |
| `src/lib`, `src/i18n` | Learning services, validation and dictionaries |
| `supabase/migrations` | Database evolution |
| `content`, `public` | Pilot material and public assets. Live catalog counts come from the platform. |
| `tests`, `scripts` | Regression suites and development tools |
| `docs`, `marketing` | Release materials, historical engineering reports and brand assets |

## Future direction

The [roadmap](ROADMAP.md) explores dedicated practice environments, AI-assisted review of bug reports and test cases, a learning assistant, more paths, business QA services and connections to real testing projects. These are future plans.

## Founder

**Ibraheem Jawabreh** specializes in web development, mobile application development and software quality assurance.

[LinkedIn](https://www.linkedin.com/in/ibraheem-jawabreh-030983272) · [GitHub](https://github.com/ibraheemjawabreh) · [ibraheemjawabra@gmail.com](mailto:ibraheemjawabra@gmail.com)

[Changelog](CHANGELOG.md) · [Report a security concern](SECURITY.md)

No open-source license is included. Contact the founder about reuse of code, educational material or branding.
