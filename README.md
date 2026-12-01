# ספר המתכונים שלי

אפליקציית PWA אישית למתכונים (גריל, מעשנה, מחבת, רטבים ופיצות). עברית ו־RTL, עובדת בלי אינטרנט, הנתונים נשמרים במכשיר (IndexedDB). האפיון המלא נמצא ב־`SPEC.md`.

## טכנולוגיה
- **React + TypeScript + Vite**: מהיר לפיתוח ולבנייה, ונבנה לקבצים סטטיים שאפשר לפרוס בחינם (GitHub Pages).
- **Dexie** (מעטפת ל־IndexedDB): אחסון מקומי עם שאילתות פשוטות ועדכון חי של המסך.
- **vite-plugin-pwa** (Workbox): Service Worker ו־manifest, כדי שהאפליקציה תעבוד אופליין ואפשר יהיה להתקין אותה.
- **dnd-kit**: גרירה לשינוי סדר, גם במגע.
- **Vitest** לבדיקות יחידה, **Playwright** לבדיקות E2E במסך של 375px.

## פקודות
```bash
npm install
npm run dev        # שרת פיתוח (נגיש גם מהרשת המקומית)
npm test           # בדיקות יחידה
npm run e2e        # בדיקות E2E (בונה ומריץ preview)
npm run build      # בנייה ל־dist/
npm run preview    # הרצת הבנייה (נגיש מהרשת המקומית)
node scripts/gen-icons.mjs   # יצירת אייקוני PNG מ־public/favicon.svg
```

## פריסה
דוחפים ל־`main` ב־GitHub, וה־workflow שב־`.github/workflows/deploy.yml` מריץ את הבדיקות ומפרסם ל־GitHub Pages
(ב־Settings → Pages צריך לבחור Source: GitHub Actions).

## מבנה
- `src/lib`: לוגיקה טהורה (כמויות, זמנים, חיפוש, גיבוי, מודל, פענוח טקסט, סיווג, פרופילי גריל)
- `src/db`: Dexie, נתוני דוגמה ופעולות על הנתונים
- `src/components`, `src/pages`: ממשק
- `tests/unit`, `e2e`: בדיקות
