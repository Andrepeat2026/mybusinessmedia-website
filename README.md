# MYbusinessmedia website

De nieuwe website van MYbusinessmedia B.V. (Deventer): vakbladen, websites, nieuwsbrieven, events voor de technische industrie. Gebouwd door Resolve IT op basis van de demo van oktober 2026, nu als eigen project.

**Deze website staat los van MYbusinessmedia Core (het CRM) en van Salesforce.** Er is geen code, geen database en geen sleutel gedeeld. Wie aan deze repo werkt, kan dus niets in het CRM aanpassen. De demo-koppeling tussen website en CRM (formulieren die direct als lead verschenen, "Verbonden met Core", het datalaagschema) is bewust niet meegenomen.

## Wie doet wat

- **MYbusinessmedia**: inhoud. Titels, edities, tarieven, events, nieuwsbrieven en teksten.
- **Resolve IT**: techniek. Hosting, opbouw, formulieren, beveiliging en doorontwikkeling.

## Opbouw

| Pad | Inhoud |
|---|---|
| `index.html` | Paginasecties met eigen routes via vercel.json en showPage() en alle vaste teksten |
| `site/js/content.js` | **De gegevens**: titels, edities, producten en tarieven, events, nieuwsbrieven |
| `site/js/site.js` | Weergave en gedrag (titels, configurator, abonneren, events, nieuws, chat-antwoorden) |
| `site/js/forms.js` | Formulierbevestiging en de chat |
| `site/css/site.css` | Huisstijl en opmaak |
| `site/img/` | Covers, schermen van de titelsites, foto's en logo's |
| `vercel.json`, `robots.txt` | Staan nu op noindex; haal dat weg bij livegang |

Klassieke scripts, geen build en geen afhankelijkheden. Gebruik voor lokale navigatietests een server die de herschrijfregels van vercel.json ondersteunt.

## Staging 2027

De MBM-brochure is de bron voor zes printplanningen. De SWZ-brochure bevat ook advertentietarieven en aanleverdata. De uitgever heeft Ports en Dredging omgewisseld naar editie 2 en 5. Onderscheid het nieuwsbriefbereik van de verzendlijst voor partnermailings. Overige prijzen en evenementen zijn testgegevens. Artikelen zijn een selectie met vaste links. De diensten van het voormalige marketingbureau zijn vervallen.

## Inhoud aanpassen

- **Teksten**: in `index.html`.
- **Titels, edities, tarieven, events, nieuwsbrieven**: in `site/js/content.js`, een regel per record. Edities met een datum in de toekomst verschijnen vanzelf als "volgende editie". Bij een wijziging in een script of stijlbestand het `?v=`-nummer in `index.html` ophogen, zodat bezoekers de nieuwe versie krijgen.
- **Cijfers per titel** (oplage, bereik, pageviews): de publieke cijfers van mybusinessmedia.nl, in `brands` in `content.js`.
- Het **SAFETY Event 2027** (locatie, capaciteit, prijs, programma) is nog demo-inhoud en moet door MYbusinessmedia worden aangevuld of gecorrigeerd.
- Beelden komen van mybusinessmedia.nl en de titelsites; controleer vóór livegang of ze rechtenvrij zijn voor gebruik.

## Open punten voor livegang

1. **Formulieren staan in testmodus** (`DEMO = true` in `site/js/forms.js`): ze tonen een bevestiging, maar versturen niets. De ontvanger van aanvragen (mail, formulierservice of een eigen endpoint) wordt aangesloten in `deliver()`. Besluit: waar komen aanvragen binnen en wie volgt ze op.
2. **Hosting en domein**: de site draait op Vercel (project `mybusinessmedia-website`, team And Repeat); elke push naar `main` wordt automatisch uitgerold. Er is nog geen eigen domein gekoppeld.
3. **Cookies en meting** (analytics, toestemmingsbanner), privacyverklaring en voorwaarden.
4. **noindex weghalen** (meta-tag in `index.html`, header in `vercel.json`, `robots.txt`) en een sitemap toevoegen.
5. **Inhoud controleren** door MYbusinessmedia, vooral edities, tarieven, SAFETY Event en de beelden.

## Afspraken

- Wijzigingen via een branch en pull request; `main` is wat live gaat.
- Geen gegevens van klanten, medewerkers of abonnees in deze repo en geen sleutels of wachtwoorden.
