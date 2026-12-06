# RačuniAvto

Spletna aplikacija za avtomatizacijo obdelave prejetih računov — od zajema dokumenta (PDF/JPG/PNG ali kamera na telefonu) prek samodejnega izvlečka podatkov (`pdf.js` + `Tesseract.js`), dvostolpčnega pregleda in validacije slovenskih davčnih podatkov do potrditve in izvoza v Excel-prijazen CSV.

## Funkcionalnosti

- **Uporabniki in varnost**: registracija, prijava, odjava (Supabase Auth), zaščitene poti prek Next.js 16 `proxy.ts`, Row Level Security (RLS) v bazi in zasebni Storage bucket z dostopom izključno prek kratkoživih podpisanih URL-jev.
- **Življenjski cikel računa**: `Naloženo → OCR v obdelavi → Za pregled → Potrjeno → Izvoženo` (dodatno `Napaka OCR` in `Zavrnjeno`).
- **Pametni izvleček podatkov**:
  - Za PDF z besedilnim slojem najprej uporabi `pdfjs-dist` (`pdf.js`).
  - Za slike (JPG, PNG) in skenirane PDF-je uporabi `tesseract.js` (`slv+eng`) v brskalniku.
  - Zanesljivost po poljih: polja pod pragom **80 %** se v obrazcu obarvajo rumeno.
- **Dvostolpčni pregled in validacije**:
  - Levo predogled dokumenta (PDF/slika z povečavo in možnostjo zamenjave datoteke), desno urejevalni obrazec.
  - Preverjanje obveznih polj, datuma, `neto + DDV = bruto` (opozorilo ob neujemanju), kontrolne števke slovenske davčne številke (mod-11), IBAN-a (mod-97) ter opozorilo na podvojene račune (isti dobavitelj + številka računa).
  - Potrditev zaklene urejanje (z možnostjo *Odkleni za popravek*), zavrnitev z obveznim razlogom, brisanje s potrditvenim oknom in dnevnik sprememb.
- **Izvoz CSV za Excel**: UTF-8 z BOM, ločilo `;`, decimalna vejica `,`, datum `DD.MM.YYYY`, prehod statusa v `Izvoženo` in zgodovina izvozov s ponovnim prenosom.
- **Nadzorna plošča**: KPI kartice, grafa Recharts (zneski po mesecih in top 5 dobaviteljev) ter seznam »Zahteva pozornost«.

---

## Demo račun

Ob prvi prijavi spodnjega uporabnika aplikacija samodejno ustvari 24 realističnih računov v vseh statusih (z 22 % in 9,5 % DDV, računi z nizko zanesljivostjo OCR, zapadlim in podvojenim računom), 4 priložene vzorčne PDF-je in en zgodovinski izvoz CSV:

- **E-pošta**: `demo@racuniavto.si`
- **Geslo**: `RacuniAvtoDemo2026!`

Vzorčni PDF računi za takojšen preizkus OCR so na voljo tudi v `public/samples/` ter neposredno na strani `/racuni/novi`.

---

## Okoljske spremenljivke

Ustvarite datoteko `.env.local` (glejte `.env.example`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://vas-projekt.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=vas-anon-javni-kljuc

# Opcijsko: samo za CLI skripto `npm run seed:demo-user`
# SUPABASE_SERVICE_ROLE_KEY=vas-service-role-kljuc
```

---

## Nastavitev baze Supabase

1. Ustvarite nov projekt na [supabase.com](https://supabase.com).
2. V **SQL Editorju** zaženite celotno vsebino datoteke [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql).
   Ta migracija ustvari:
   - tabele `invoices`, `invoice_audit_logs`, `csv_exports`, `csv_export_items`,
   - vse indekse in sprožilec `updated_at`,
   - pravila **Row Level Security (RLS)** (`auth.uid() = user_id`),
   - zasebni Storage bucket `invoices` (omejitev 10 MB, PDF/JPG/PNG/CSV) in Storage RLS politike za mapo `{auth.uid()}/...`.
3. Za demo račun v **Authentication → Users** dodajte uporabnika:
   - Email: `demo@racuniavto.si`
   - Password: `RacuniAvtoDemo2026!`
   - Označite **Auto Confirm User** (ali zaženite `npm run seed:demo-user` z nastavljenim `SUPABASE_SERVICE_ROLE_KEY`).
   Ob prvi prijavi v aplikacijo se demo podatki samodejno zapišejo v bazo.

---

## Zagon lokalno

```bash
npm install
npm run dev
```

Aplikacija bo dosegljiva na `http://localhost:3000`.

Za ponovno generiranje 4 vzorčnih PDF računov v `public/samples/`:

```bash
npm run samples:generate
```

---

## Deploy na Vercel

1. Projekt naložite v Git repozitorij (GitHub/GitLab/Bitbucket) ali uporabite `vercel`.
2. V nastavitvah projekta na Vercelu (**Settings → Environment Variables**) dodajte:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. V Supabase (**Authentication → URL Configuration**) dodajte svoj Vercel URL med **Site URL** in **Redirect URLs** (npr. `https://vas-projekt.vercel.app/**`).
4. Zaženite deploy (`vercel --prod` ali samodejno prek Git integracije).

---

## Znane omejitve OCR

1. **Skenirani in slabo osvetljeni dokumenti**: kakovost prepoznave pri `Tesseract.js` je močno odvisna od ločljivosti, kontrasta in poravnave fotografije (priporočeno vsaj 200–300 DPI ter ravno fotografiranje brez senc).
2. **Nestandardne postavitve računov**: razčlenjevalnik polj temelji na slovenskih in angleških ključnih besedah ter vzorcih; pri računih z nenavadnimi oznakami ali večstolpčnimi povzetki lahko katero polje ostane prazno ali dobi zanesljivost pod 80 % (obarvano rumeno za ročni pregled).
3. **Večstopenjski DDV na enem računu**: obrazec shranjuje eno glavno stopnjo DDV in skupni neto/DDV/bruto znesek; računi z mešanimi stopnjami (npr. 22 % in 9,5 % hkrati) zahtevajo ročno potrditev skupnega zneska DDV.
4. **Omejitev strani pri skeniranih PDF-jih**: zaradi odzivnosti brskalnika se pri skeniranih (slikovnih) PDF-jih OCR izvede na prvih 3 straneh, pri PDF-jih z besedilnim slojem (`pdf.js`) pa na prvih 5 straneh.
5. **Prvi zagon Tesseract.js**: ob prvi obdelavi slike brskalnik prenese jezikovna modela `slv` in `eng`, kar lahko traja nekaj sekund (nato ju brskalnik predpomni).
