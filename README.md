# Avtomatski Računi

Spletna poslovna aplikacija za avtomatizacijo zajema, preverjanja, potrjevanja in izvoza prejetih računov.

---

## 1. Namen aplikacije

**Avtomatski Računi** je zasnovan za podjetja in računovodske pisarne, ki želijo poenostaviti obdelavo prejetih računov dobaviteljev na računalniku in telefonu:

- **Zajem dokumentov in ročni vnos**: nalaganje več PDF-jev ali slik (JPG/PNG do 10 MB), fotografiranje računa s kamero na telefonu ter ročni vnos brez dokumenta.
- **Samodejni izvleček podatkov**: iz PDF-jev z besedilnim slojem hitro izvleče polja prek `pdf.js`, pri slikah in skeniranih PDF-jih pa uporabi `Tesseract.js` OCR (slovenščina in angleščina). Polja z zanesljivostjo pod **80 %** se označijo za prednostni pregled.
- **Dvostolpčni pregled in validacija**: predogled dokumenta prek kratkoživih podpisanih URL-jev ob urejevalnem obrazcu, preverjanje slovenske davčne številke (mod-11), IBAN-a (mod-97), datumov, ujemanja `neto + DDV = bruto` ter zaznava podvojenih računov.
- **Poslovni tok in revizijska sled**: sledenje statusom `Naloženo → OCR v obdelavi → Za pregled → Potrjeno → Izvoženo` (dodatno `Napaka OCR` in `Zavrnjeno`), zaklepanje potrjenih računov (z možnostjo *Odkleni za popravek*) in dnevnik vseh sprememb.
- **Izvoz za Excel**: večkratni izbor potrjenih računov in izvoz v CSV (UTF-8 z BOM, ločilo `;`, decimalna vejica `,`, datum `DD.MM.YYYY`) z zgodovino izvozov in ponovnim prenosom.
- **Nadzorna plošča in varnost**: KPI kartice, graf mesečnih stroškov in top 5 dobaviteljev, seznam *Zahteva pozornost* ter popolna izolacija podatkov med uporabniki prek Supabase **Row Level Security (RLS)**. Dostop v aplikacijo je omogočen izključno pooblaščenim uporabnikom prek prijave (samoregistracija v vmesniku je onemogočena).

---

## 2. Uporabljena orodja in tehnologije

| Področje | Orodje / knjižnica | Namen |
| --- | --- | --- |
| **Ogrodje in jezik** | Next.js `16.5.0` (App Router, `proxy.ts`), React `19.3.1`, TypeScript `^5` | Strežniško in odjemalsko upodabljanje, API poti, zaščita poti |
| **Oblikovanje in UI** | Tailwind CSS `4.3.3`, pisava `Inter` (`next/font/google`), `lucide-react` | Enoten poslovni mini design sistem, odzivna namizna in mobilna postavitev |
| **Baza, Auth in shramba** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) | Postgres baza z RLS, prijava uporabnikov, zasebni bucket `invoices` s podpisanimi URL-ji |
| **Izvleček besedila in OCR** | `pdfjs-dist` (`pdf.js`), `tesseract.js` (`slv+eng`) | Branje besedilnega sloja PDF ter OCR za slike in skenirane PDF-je |
| **Vizualizacija podatkov** | `recharts` | Mesečni grafikon zneskov na nadzorni plošči |
| **Vzorčni PDF-ji** | `pdf-lib`, `@pdf-lib/fontkit` | Generiranje 4 vzorčnih slovenskih PDF računov v `public/samples/` |
| **Kakovost kode** | ESLint `^10` (`eslint-config-next`) | Statično preverjanje kode in pravil React/Next.js |
| **Gostovanje** | Vercel | Produkcijski deploy aplikacije |

---

## 3. Navodila za zagon

### Predpogoji

- **Node.js** 20+ (priporočeno LTS) in **npm**
- Račun in projekt na **Supabase** ([supabase.com](https://supabase.com))

### Korak 1: Namestitev odvisnosti

```bash
npm install
```

### Korak 2: Nastavitev okoljskih spremenljivk

Ustvarite datoteko `.env.local` v korenu projekta (glejte `.env.example`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://vas-projekt.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=vas-anon-javni-kljuc

# Opcijsko: samo za CLI skripto za ustvarjanje demo uporabnika
# SUPABASE_SERVICE_ROLE_KEY=vas-service-role-kljuc
```

### Korak 3: Nastavitev baze Supabase in uporabnikov

1. V Supabase **SQL Editorju** zaženite celotno migracijo [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql).
   Ta ustvari tabele (`invoices`, `invoice_audit_logs`, `csv_exports`, `csv_export_items`), indekse, sprožilec `updated_at`, pravila **Row Level Security (RLS)** ter zasebni Storage bucket `invoices` (največ 10 MB na datoteko, dovoljeni tipi PDF/JPG/PNG/CSV).
2. Ker je javna samoregistracija odstranjena, uporabnike ustvarite v Supabase **Authentication → Users** (označite *Auto Confirm User*).
3. Za preizkus z demo podatki ustvarite demo uporabnika (ročno v Supabase ali z `npm run seed:demo-user` ob nastavljenem `SUPABASE_SERVICE_ROLE_KEY`):
   - **E-pošta**: `demo@racuniavto.si`
   - **Geslo**: `RacuniAvtoDemo2026!`

   Ob prvi prijavi tega uporabnika aplikacija samodejno ustvari 24 realističnih računov v vseh statusih, priloži 4 vzorčne PDF račune in zapiše en zgodovinski CSV izvoz.

### Korak 4: Lokalni zagon

```bash
npm run dev
```

Aplikacija je nato dostopna na `http://localhost:3000`.

Dodatni ukazi:

```bash
npm run lint              # Preverjanje kakovosti kode (ESLint)
npm run build             # Produkcijska gradnja
npm run samples:generate  # Ponovno generiranje 4 vzorčnih PDF-jev v public/samples/
```

### Korak 5: Deploy na Vercel

1. Kodo naložite v Git repozitorij (ali uporabite Vercel CLI).
2. V nastavitvah projekta na Vercelu (**Settings → Environment Variables**) dodajte:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. V Supabase (**Authentication → URL Configuration**) dodajte svoj javni Vercel URL med **Site URL** in **Redirect URLs** (`https://vasa-domena.vercel.app/**`).
4. Zaženite produkcijski deploy.

---

## Znane omejitve OCR

1. **Kakovost zajema**: natančnost prepoznave pri `Tesseract.js` je močno odvisna od ločljivosti, osvetlitve in poravnave fotografije ali skena (priporočeno 200–300 DPI brez senc).
2. **Nestandardni obrazci računov**: razčlenjevalnik polj temelji na slovenskih in angleških oznakah; pri nestandardnih postavitvah lahko posamezno polje ostane prazno ali dobi zanesljivost pod 80 % (rumena označba za ročni pregled).
3. **Več stopenj DDV na istem računu**: obrazec shranjuje eno glavno stopnjo DDV ter skupni neto, DDV in bruto znesek; pri mešanih stopnjah (npr. 22 % in 9,5 % hkrati) je treba zneske preveriti ročno.
4. **Omejitev števila strani**: za odzivnost brskalnika se pri PDF-jih z besedilnim slojem (`pdf.js`) obdelajo prve 5 strani, pri skeniranih PDF-jih (`Tesseract.js`) pa prve 3 strani.
5. **Prvi zagon v brskalniku**: ob prvi obdelavi slike brskalnik prenese jezikovna modela `slv` in `eng`, zato prvi OCR traja nekaj sekund dlje.
